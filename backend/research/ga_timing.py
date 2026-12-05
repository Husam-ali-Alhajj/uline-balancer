"""GA timing on the 50-task benchmark rows (follow-up to task A.4.5). Research only. From backend/:

    python -m research.ga_timing            # GA default and straight-line GA, seeds 1-3, one process
    python -m research.ga_timing --m1-max   # M1_n50 loose at the maximum settings, seeds 1-3

Runs one GA at a time in this process and nothing else, so the times are not disturbed by CP-SAT or by
parallel workers. For comparison it times 9 generated 50-task instances from scripts/ga_quality.py (chain,
wide, mixed; indices 0-2) under the same conditions. Records time, generations run and stop reason.
"""

from __future__ import annotations

import argparse
import statistics
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import benchmark  # noqa: E402
from ga_quality import make_instance  # noqa: E402

from app.ga import engine  # noqa: E402
from app.ga.placement import check_solution  # noqa: E402
from app.services.instance import to_instance  # noqa: E402

SEEDS = (1, 2, 3)
MAX_SETTINGS = {"population_size": 500, "max_generations": 1000}  # stagnation limit stays at the default


def timed(inst, settings: dict, seed: int, straight: bool = False) -> dict:  # noqa: ANN001
    started = time.perf_counter()
    outcome = engine.solve(inst, settings, seed=seed, time_limit_s=benchmark.GA_TIME_LIMIT_S, straight=straight)
    seconds = time.perf_counter() - started
    stations = [[p.name for p in s] for s in outcome.stations]
    assert check_solution(inst, stations, straight) == []
    return {"seconds": seconds, "generations": outcome.generations_run, "stop": outcome.stop_reason,
            "stations": len(stations)}


def summary(label: str, runs: list[dict]) -> None:
    secs = [r["seconds"] for r in runs]
    gens = [r["generations"] for r in runs]
    stops = {s: sum(r["stop"] == s for r in runs) for s in sorted({r["stop"] for r in runs})}
    per_gen = [r["seconds"] / max(1, r["generations"]) * 1000 for r in runs]
    print(f"{label:<34} runs {len(runs):>2} | s min {min(secs):.2f} median {statistics.median(secs):.2f} "
          f"max {max(secs):.2f} | generations min {min(gens)} median {statistics.median(gens):g} max {max(gens)} "
          f"| ms/generation median {statistics.median(per_gen):.1f} | stop {stops}")


def fifty_task_rows() -> list[tuple[str, object]]:
    params, tasks, _ = benchmark.read_workbook(benchmark.WORKBOOK)
    rows = benchmark.check_parameters(params, tasks)
    return [(f"{r['name']} {r['level']}", to_instance(r["problem"])) for r in rows if len(r["problem"].tasks) == 50]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--m1-max", action="store_true", help="M1_n50 loose at the maximum settings instead")
    args = parser.parse_args()

    if args.m1_max:
        inst = dict(fifty_task_rows())["M1_n50 loose"]
        for seed in SEEDS:
            r = timed(inst, MAX_SETTINGS, seed)
            print(f"M1_n50 loose, max settings, seed {seed}: {r['stations']} stations, {r['seconds']:.1f} s, "
                  f"{r['generations']} generations, stop {r['stop']}")
        return

    groups = {"benchmark 50 tasks, U-line GA": [], "benchmark 50 tasks, straight GA": [],
              "generated 50 tasks, U-line GA": [], "generated 50 tasks, straight GA": []}
    for name, inst in fifty_task_rows():
        for seed in SEEDS:
            u, s = timed(inst, {}, seed), timed(inst, {}, seed, straight=True)
            groups["benchmark 50 tasks, U-line GA"].append(u)
            groups["benchmark 50 tasks, straight GA"].append(s)
            print(f"{name:<14} seed {seed}: U {u['seconds']:.2f} s, {u['generations']} gen, {u['stop']:<15} | "
                  f"straight {s['seconds']:.2f} s, {s['generations']} gen, {s['stop']}")
    for shape in ("chain", "wide", "mixed"):
        for index in range(3):
            inst = make_instance(shape, 50, index)
            for seed in SEEDS:
                groups["generated 50 tasks, U-line GA"].append(timed(inst, {}, seed))
                groups["generated 50 tasks, straight GA"].append(timed(inst, {}, seed, straight=True))
    print()
    for label, runs in groups.items():
        summary(label, runs)


if __name__ == "__main__":
    main()
