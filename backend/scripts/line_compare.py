"""Straight line vs U-line (IE formulas document section 10; report only, not part of the app). From backend/:

Superseded for the report by `python scripts/make_results.py --table line` (docs/results/line.md), which also
makes chain rows exact at 50 tasks. Kept for its process-pool run of the GA on both lines.


    python scripts/line_compare.py [--workers 14]

Same instances as ga_quality.py (sizes 8, 12 and 50; chain, wide, mixed; 30 instances each), the same default GA
settings and the same seeds (1, 2, 3) for both lines; only the eligibility rule differs (`straight=True`).
Up to 12 tasks both lines are also solved exactly. "U saves" = the instance's best U-line result over the
three seeds uses at least one station fewer than its best straight-line result.
"""

from __future__ import annotations

import argparse
import statistics
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from ga_quality import GA_SEEDS, INSTANCES, SHAPES, make_instance  # noqa: E402

from app.ga import engine  # noqa: E402
from app.ga.exact import solve_exact  # noqa: E402
from app.ga.placement import check_solution  # noqa: E402

SIZES = (8, 12, 50)


def _job(job: tuple[str, int, int, int, bool]) -> tuple[tuple[str, int, int, int, bool], int]:
    shape, n, index, seed, straight = job
    inst = make_instance(shape, n, index)
    outcome = engine.solve(inst, {}, seed=seed, straight=straight)
    names = [[p.name for p in s] for s in outcome.stations]
    assert check_solution(inst, names, straight=straight) == []
    return job, len(names)


def _exact(job: tuple[str, int, int, bool]) -> tuple[tuple[str, int, int, bool], int]:
    shape, n, index, straight = job
    result = solve_exact(make_instance(shape, n, index), straight=straight)
    assert result.status == "optimal"
    return job, result.num_stations


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=14)
    args = parser.parse_args()
    jobs = [(s, n, i, seed, straight) for n in SIZES for s in SHAPES for i in range(INSTANCES)
            for seed in GA_SEEDS for straight in (True, False)]
    exact_jobs = [(s, n, i, straight) for n in SIZES if n <= 12 for s in SHAPES for i in range(INSTANCES)
                  for straight in (True, False)]
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        ga = dict(pool.map(_job, jobs))
        exact = dict(pool.map(_exact, exact_jobs))

    print("| shape | size | straight: mean stations | U-line: mean stations | U saves >= 1 station "
          "| exact straight | exact U-line | exact: U saves >= 1 station |")
    print("|---|---|---|---|---|---|---|---|")
    for n in SIZES:
        for s in SHAPES:
            keys = range(INSTANCES)
            mean = {line: statistics.mean(ga[(s, n, i, seed, line)] for i in keys for seed in GA_SEEDS)
                    for line in (True, False)}
            best = {line: [min(ga[(s, n, i, seed, line)] for seed in GA_SEEDS) for i in keys] for line in (True, False)}
            saves = sum(u < st for u, st in zip(best[False], best[True], strict=True)) / INSTANCES
            row = [s, str(n), f"{mean[True]:.2f}", f"{mean[False]:.2f}", f"{100 * saves:.0f}%"]
            if n <= 12:
                ex = {line: [exact[(s, n, i, line)] for i in keys] for line in (True, False)}
                ex_saves = sum(u < st for u, st in zip(ex[False], ex[True], strict=True)) / INSTANCES
                row += [f"{statistics.mean(ex[True]):.2f}", f"{statistics.mean(ex[False]):.2f}", f"{100 * ex_saves:.0f}%"]
            else:
                row += ["n/a", "n/a", "n/a"]
            print("| " + " | ".join(row) + " |")


if __name__ == "__main__":
    main()
