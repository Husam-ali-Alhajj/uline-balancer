"""Can the GA's encoding reach every proven optimum of the benchmark? (task A.5.2). Research only. From backend/,
with requirements-research.txt installed:

    python -m research.reachability [--out FILE.json]

For every benchmark row that CP-SAT proves optimal (the same deterministic settings as scripts/benchmark.py):
build a chromosome from the optimal stations, station by station, each station in its place_station order, and
decode it. "Reached" = the decoded solution has the optimal station count.

The decoder closes a station only when no eligible task fits any more. An optimal station that could still take
an eligible task of a later station is "not maximal" (closed early by the optimum): the decoder fills it, so the
decoded stations can differ from the optimum, and the count may or may not stay optimal. Reported per row.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import benchmark  # noqa: E402

from app.ga import engine  # noqa: E402
from app.ga.decoder import decode  # noqa: E402
from app.ga.placement import check_solution, is_eligible, place_station  # noqa: E402
from app.ga.types import EPS, Instance  # noqa: E402
from app.services.instance import to_instance  # noqa: E402
from research.unfolded_u import solve_unfolded  # noqa: E402


def chromosome_from(instance: Instance, stations: list[list[str]]) -> list[str]:
    """Stations in order, each in place_station order (a valid placement order)."""
    chromosome: list[str] = []
    assigned: set[str] = set()
    for station in stations:
        placed = place_station(instance, station, assigned)
        if placed is None:
            raise AssertionError("an optimal station has no valid placement order")
        chromosome += [p.name for p in placed]
        assigned.update(station)
    return chromosome


def not_maximal(instance: Instance, stations: list[list[str]]) -> list[int]:
    """1-based indices of stations that could still take an eligible task of a later station."""
    succ = instance.successors()
    assigned: set[str] = set()
    found = []
    for index, station in enumerate(stations, start=1):
        assigned.update(station)
        room = instance.cycle_time - sum(instance.times[t] for t in station)
        later = [t for t in instance.order if t not in assigned]
        if any(instance.times[t] <= room + EPS and is_eligible(instance, t, assigned, succ) is not None for t in later):
            found.append(index)
    return found


def check_row(row: dict) -> dict:
    inst = to_instance(row["problem"])
    greedy = decode(inst, engine.greedy_chromosome(inst))
    cp = solve_unfolded(inst, max_stations=len(greedy), hint=greedy, batch_limit=benchmark.BATCH_LIMIT,
                        **benchmark.CP_SAT_SETTINGS)
    if cp.status != "optimal":
        return {"row": f"{row['name']} {row['level']}", "proved": False}
    assert check_solution(inst, cp.stations) == []
    decoded = decode(inst, chromosome_from(inst, cp.stations))
    assert check_solution(inst, decoded) == []
    early = not_maximal(inst, cp.stations)
    return {
        "row": f"{row['name']} {row['level']}", "proved": True, "optimum": cp.num_stations,
        "decoded": len(decoded), "reached": len(decoded) == cp.num_stations,
        "identical": [sorted(s) for s in decoded] == [sorted(s) for s in cp.stations],
        "not_maximal_stations": early, "optimal_stations": cp.stations,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", type=Path, help="also write the rows as JSON")
    args = parser.parse_args()
    params, tasks, _ = benchmark.read_workbook(benchmark.WORKBOOK)
    rows = [check_row(r) for r in benchmark.check_parameters(params, tasks)]
    print("| Row | Optimum | Decoded stations | Reached | Same stations | Optimal stations that are not maximal |")
    print("|---|---|---|---|---|---|")
    for r in rows:
        if r["proved"]:
            print(f"| {r['row']} | {r['optimum']} | {r['decoded']} | {'yes' if r['reached'] else 'no'} | "
                  f"{'yes' if r['identical'] else 'no'} | {r['not_maximal_stations'] or 'none'} |")
    skipped = [r["row"] for r in rows if not r["proved"]]
    print(f"\nNot proved optimal (skipped): {', '.join(skipped)}")
    if args.out:
        args.out.write_text(json.dumps(rows, indent=1) + "\n")


if __name__ == "__main__":
    main()
