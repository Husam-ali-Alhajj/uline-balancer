"""Training and test data for the main-issue model (deliverable "Training data"). Run from backend/:

    python -m ml_training.generate_data --seed-set train --count 2000 --out ml_training/data/train.csv
    python -m ml_training.generate_data --seed-set test --count 600 --out ml_training/data/test.csv

For every generated instance (ml_training/generator.py) three solutions are made, so the data holds good,
average and poor balances:
  ga        the real GA (app/ga/engine.py) with quick settings and the instance index as seed
  baseline  the D8 baseline (largest task first, decoded; app/ga/baseline.py)
  random    one random task order, decoded (a feasible but usually poor balance)
Every solution is checked with check_solution before it is used. Each row holds the features of
app/ml/features.py and the rule-based label of app/ml/main_issue.py, built from the same RecommendationInput
the app passes to the recommender. Standard library only. The CSV files are generated, not committed.
"""

from __future__ import annotations

import argparse
import csv
import math
import random
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from app.ga import engine
from app.ga.baseline import solve_baseline
from app.ga.decoder import decode
from app.ga.metrics import compute_metrics
from app.ga.placement import check_solution
from app.ml.features import FEATURE_NAMES, extract
from app.ml.interface import RecommendationInput
from app.ml.main_issue import label
from ml_training.generator import GeneratedInstance, generate

QUICK_SETTINGS = {"population_size": 30, "max_generations": 60, "stagnation_limit": 20}
META_COLUMNS = ("instance", "source", "shape", "time_profile")


def recommendation_input(gen: GeneratedInstance, stations: list[list[str]]) -> RecommendationInput:
    """The same RecommendationInput that app/services/solver.py builds for a solution."""
    inst = gen.instance
    problems = check_solution(inst, stations)
    if problems:
        raise AssertionError(f"{gen.seed_label}: infeasible solution: {problems}")
    loads = [sum(inst.times[name] for name in station) for station in stations]
    total = sum(inst.times.values())
    min_stations = max(1, math.ceil(total / inst.cycle_time - 1e-9))
    metrics = compute_metrics(inst.cycle_time, loads, min_stations)
    return RecommendationInput(
        cycle_time=inst.cycle_time,
        min_stations=min_stations,
        num_stations=len(loads),
        efficiency=metrics.efficiency,
        station_loads=loads,
        task_times=dict(inst.times),
        high_idle_stations=metrics.high_idle_stations,
    )


def solutions(gen: GeneratedInstance, index: int) -> dict[str, list[list[str]]]:
    inst = gen.instance
    outcome = engine.solve(inst, QUICK_SETTINGS, seed=index, time_limit_s=30.0)
    rng = random.Random(f"uline-ml-random-order:{gen.seed_label}")
    return {
        "ga": [[p.name for p in station] for station in outcome.stations],
        "baseline": solve_baseline(inst),
        "random": decode(inst, rng.sample(list(inst.order), len(inst.order))),
    }


def rows_for(job: tuple[str, int]) -> list[dict]:
    seed_set, index = job
    gen = generate(index, seed_set)
    rows = []
    for source, stations in solutions(gen, index).items():
        features = extract(recommendation_input(gen, stations))
        rows.append(
            {"instance": gen.seed_label, "source": source, "shape": gen.shape, "time_profile": gen.time_profile}
            | features
            | {"label": label(features)}
        )
    return rows


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--seed-set", default="train")
    parser.add_argument("--count", type=int, default=1500, help="number of instances (3 rows each)")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--workers", type=int, default=None)
    args = parser.parse_args()

    jobs = [(args.seed_set, i) for i in range(args.count)]
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        rows = [row for chunk in pool.map(rows_for, jobs, chunksize=8) for row in chunk]

    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=[*META_COLUMNS, *FEATURE_NAMES, "label"])
        writer.writeheader()
        writer.writerows(rows)
    counts: dict[str, int] = {}
    for row in rows:
        counts[row["label"]] = counts.get(row["label"], 0) + 1
    print(f"{len(rows)} rows written to {args.out}; labels: {dict(sorted(counts.items()))}")


if __name__ == "__main__":
    main()
