"""Agreement check (task A.4.4): the section 6 CP-SAT model against exact.py. Run from backend/:

    python -m research.compare_exact [--out ../docs/results/unfolded_u_agreement.json]

For every instance:
  1. both solvers must prove the optimum, and the optimal station counts must be equal;
  2. the CP-SAT solution must pass check_solution (model solution -> valid under the app's U-line rule);
  3. exact.py's stations, fixed as x_ij in the model, must be feasible there with the same count
     (app solution -> valid in the model).
A failing instance is shrunk to the smallest one that still fails (one task removed at a time).

Instances (seeds fixed, string seeds hashed with SHA-512, so stable on every machine), 3 to 10 tasks, C = 20:
  chain:   T0 -> T1 -> ... ; integer times 1..20
  wide:    each task gets, with probability 0.5, one predecessor among all earlier tasks (a forest)
  mixed:   each task gets 1 or 2 predecessors among the 5 tasks just before it
  dense:   each earlier task is a predecessor with probability 0.35
  decimal: the mixed graph with times 0.5..20.0 in steps of 0.1
  tenths:  the mixed graph with times 0.1..2.8 in steps of 0.1 and C = 2.8. Stations often fill to exactly C,
           and the float sum is then often a little above C (0.1 + 2.7 = 2.8000000000000003; with C = 1.0 this
           never happens). This tests the tolerance (EPS = 1e-9 in exact.py and check_solution) against the
           model's exact integers
Input order is shuffled.
"""

from __future__ import annotations

import argparse
import json
import random
import statistics
import time
from pathlib import Path

from app.ga.exact import solve_exact
from app.ga.placement import check_solution
from app.ga.types import Instance
from research.unfolded_u import solve_unfolded

CYCLE = 20.0
SHAPES = ("chain", "wide", "mixed", "dense", "decimal", "tenths")
SIZES = tuple(range(3, 11))
PER_SIZE = 6  # 6 shapes x 8 sizes x 6 = 288 instances


def make_instance(shape: str, n: int, index: int) -> Instance:
    rng = random.Random(f"unfolded:{shape}-{n}-{index}")
    names = [f"T{i}" for i in range(n)]
    preds: dict[str, tuple[str, ...]] = {}
    for i, name in enumerate(names):
        earlier = names[:i]
        if not earlier:
            preds[name] = ()
        elif shape == "chain":
            preds[name] = (earlier[-1],)
        elif shape == "wide":
            preds[name] = (rng.choice(earlier),) if rng.random() < 0.5 else ()
        elif shape == "dense":
            preds[name] = tuple(h for h in earlier if rng.random() < 0.35)
        else:  # mixed, decimal, tenths
            window = earlier[-5:]
            preds[name] = tuple(sorted(rng.sample(window, min(len(window), rng.choice([1, 2])))))
    cycle = CYCLE
    if shape == "decimal":
        times = {x: rng.randint(5, 200) / 10 for x in names}
    elif shape == "tenths":
        times = {x: rng.randint(1, 28) / 10 for x in names}
        cycle = 2.8
    else:
        times = {x: float(rng.randint(1, int(CYCLE))) for x in names}
    order = names[:]
    rng.shuffle(order)
    return Instance(times=times, predecessors=preds, cycle_time=cycle, order=tuple(order))


def compare(inst: Instance) -> dict:
    started = time.perf_counter()
    exact = solve_exact(inst)
    exact_seconds = time.perf_counter() - started
    model = solve_unfolded(inst)
    fixed = solve_unfolded(inst, fixed=exact.stations)
    loads = [sum(inst.times[t] for t in group) for group in exact.stations]
    problems = check_solution(inst, model.stations) if model.stations else ["no CP-SAT solution"]
    ok = (
        exact.status == "optimal"
        and model.status == "optimal"
        and exact.num_stations == model.num_stations
        and not problems
        and fixed.status == "optimal"
        and fixed.num_stations == exact.num_stations
    )
    return {
        "ok": ok,
        "exact_status": exact.status,
        "exact_stations": exact.num_stations,
        "exact_seconds": round(exact_seconds, 4),
        "model_status": model.status,
        "model_stations": model.num_stations,
        "model_seconds": round(model.seconds, 4),
        "check_solution": problems,
        "full_stations": sum(abs(load - inst.cycle_time) <= 1e-6 for load in loads),
        "float_overshoots": sum(inst.cycle_time < load <= inst.cycle_time + 1e-6 for load in loads),
        "fixed_status": fixed.status,
        "fixed_stations": fixed.num_stations,
    }


def _without(inst: Instance, task: str) -> Instance:
    """Remove one task; its successors inherit its predecessors, so every other precedence path is kept."""
    preds = {}
    for name in inst.order:
        if name == task:
            continue
        own = [h for h in inst.predecessors[name] if h != task]
        if task in inst.predecessors[name]:
            own += [h for h in inst.predecessors[task] if h not in own]
        preds[name] = tuple(own)
    return Instance(
        times={k: v for k, v in inst.times.items() if k != task},
        predecessors=preds,
        cycle_time=inst.cycle_time,
        order=tuple(n for n in inst.order if n != task),
    )


def shrink(inst: Instance) -> Instance:
    """Smallest instance (by removing tasks one at a time) on which the comparison still fails."""
    smaller = True
    while smaller and len(inst.order) > 1:
        smaller = False
        for task in inst.order:
            candidate = _without(inst, task)
            if not compare(candidate)["ok"]:
                inst, smaller = candidate, True
                break
    return inst


def _describe(inst: Instance) -> dict:
    return {"C": inst.cycle_time, "tasks": {n: [inst.times[n], list(inst.predecessors[n])] for n in inst.order}}


def _stats(values: list[float]) -> dict:
    return {"mean": round(statistics.mean(values), 4), "median": round(statistics.median(values), 4),
            "max": round(max(values), 4)}


def run(sizes: tuple[int, ...] = SIZES, per_size: int = PER_SIZE) -> dict:
    rows = []
    for shape in SHAPES:
        for n in sizes:
            for index in range(per_size):
                inst = make_instance(shape, n, index)
                row = {"shape": shape, "n": n, "index": index, **compare(inst)}
                if not row["ok"]:
                    row["smallest_failing"] = _describe(shrink(inst))
                rows.append(row)
    summary = {
        "instances": len(rows),
        "agree": sum(r["ok"] for r in rows),
        "per_shape": {s: [sum(r["ok"] for r in rows if r["shape"] == s), sum(r["shape"] == s for r in rows)]
                      for s in SHAPES},
        "stations_filled_to_C": sum(r["full_stations"] for r in rows),
        "of_which_float_sum_above_C": sum(r["float_overshoots"] for r in rows),
        "stations_histogram": {k: sum(r["exact_stations"] == k for r in rows)
                               for k in sorted({r["exact_stations"] for r in rows})},
        "seconds": {
            solver: {
                "all": _stats([r[key] for r in rows]),
                "10_tasks": _stats([r[key] for r in rows if r["n"] == 10]) if 10 in sizes else None,
            }
            for solver, key in (("cp_sat", "model_seconds"), ("exact_py", "exact_seconds"))
        },
        "mismatches": [r for r in rows if not r["ok"]],
    }
    return {"summary": summary, "rows": rows}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", type=Path, help="write all rows and the summary as JSON")
    args = parser.parse_args()
    result = run()
    print(json.dumps(result["summary"], indent=2))
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(result, indent=1) + "\n")


if __name__ == "__main__":
    main()
