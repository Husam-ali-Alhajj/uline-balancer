"""GA parameter study for the report (deliverable "Experiment charts"). Run from backend/:

    python -m ml_training.experiments [--instances 15] [--workers 4]

How population size, mutation rate and number of generations affect quality and run time. One setting is
changed at a time; every other setting keeps the GA default (app/ga/engine.py DEFAULTS). For the generations
study the stagnation limit is set equal to max_generations, so every run really lasts that many generations.

Instances: generated (ml_training/generator.py, seed set "experiments"), 40 and 50 tasks, every precedence
shape. Each setting runs with GA seeds 1, 2 and 3. Every solution is checked with check_solution.
Quality per run: "extra stations" = stations - the fewest stations any run of the study found for that instance,
and "fitness gap" = fitness - the best fitness any run found (both 0 = as good as the best run; the fitness
gap also shows smoother workloads at equal station counts). Runtime: seconds per run; runs are spread over
several processes, so runtimes are comparable with each other only (machine dependent).

Writes ml_training/results/experiments.csv, experiments.md and one SVG chart per parameter.
"""

from __future__ import annotations

import argparse
import csv
import statistics
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from app.ga import engine
from app.ga.placement import check_solution
from ml_training.generator import SHAPES, generate
from ml_training.svg_chart import figure, panel

RESULTS = Path(__file__).resolve().parent / "results"
SEEDS = (1, 2, 3)
STUDIES = {
    "population_size": [10, 25, 50, 100, 200],
    "mutation_rate": [0.0, 0.05, 0.1, 0.2, 0.4],
    "max_generations": [10, 25, 50, 100, 200, 400],
}
TIME_LIMIT_S = 60.0


def instance_specs(count: int) -> list[tuple[int, str, int]]:
    return [(i, SHAPES[i % len(SHAPES)], 40 if i % 2 else 50) for i in range(count)]


def settings_for(param: str, value: float) -> dict:
    settings = {param: value}
    if param == "max_generations":
        settings["stagnation_limit"] = value
    return settings


def run(job: tuple) -> dict:
    (index, shape, n), param, value, seed = job
    inst = generate(index, "experiments", shape=shape, n_tasks=n).instance
    outcome = engine.solve(inst, settings_for(param, value), seed=seed, time_limit_s=TIME_LIMIT_S)
    stations = [[p.name for p in station] for station in outcome.stations]
    if check_solution(inst, stations):
        raise AssertionError(f"infeasible solution on experiments:{index}")
    return {
        "instance": f"experiments:{index}", "shape": shape, "tasks": n, "param": param, "value": value,
        "seed": seed, "stations": len(stations), "fitness": outcome.best_fitness,
        "generations": outcome.generations_run, "stop_reason": outcome.stop_reason,
        "seconds": round(outcome.runtime_seconds, 4),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--instances", type=int, default=15)
    parser.add_argument("--workers", type=int, default=None)
    parser.add_argument("--out-dir", type=Path, default=RESULTS)
    args = parser.parse_args()

    specs = instance_specs(args.instances)
    jobs = [(spec, param, value, seed) for param, values in STUDIES.items() for value in values
            for spec in specs for seed in SEEDS]
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        rows = list(pool.map(run, jobs, chunksize=2))

    best_stations: dict[str, int] = {}
    best_fitness: dict[str, float] = {}
    for row in rows:
        key = row["instance"]
        best_stations[key] = min(best_stations.get(key, row["stations"]), row["stations"])
        best_fitness[key] = min(best_fitness.get(key, row["fitness"]), row["fitness"])
    for row in rows:
        row["extra_stations"] = row["stations"] - best_stations[row["instance"]]
        row["fitness_gap"] = round(row["fitness"] - best_fitness[row["instance"]], 6)

    args.out_dir.mkdir(parents=True, exist_ok=True)
    with (args.out_dir / "experiments.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)

    summary = {}
    for param, values in STUDIES.items():
        summary[param] = []
        for value in values:
            sel = [r for r in rows if r["param"] == param and r["value"] == value]
            summary[param].append({
                "value": value,
                "runs": len(sel),
                "extra_stations": statistics.fmean(r["extra_stations"] for r in sel),
                "fitness_gap": statistics.fmean(r["fitness_gap"] for r in sel),
                "best_share": sum(r["extra_stations"] == 0 for r in sel) / len(sel),
                "seconds": statistics.fmean(r["seconds"] for r in sel),
                "generations": statistics.fmean(r["generations"] for r in sel),
            })
        labels = [f"{s['value']:g}" for s in summary[param]]
        svg = figure([
            panel(labels, [s["extra_stations"] for s in summary[param]], "Mean extra stations",
                  param, "stations above best run"),
            panel(labels, [s["fitness_gap"] for s in summary[param]], "Mean fitness gap", param,
                  "fitness - best fitness"),
            panel(labels, [s["seconds"] for s in summary[param]], "Mean runtime", param, "seconds per run"),
        ])
        (args.out_dir / f"experiment_{param}.svg").write_text(svg, encoding="utf-8")

    md = markdown(summary, specs, len(rows))
    (args.out_dir / "experiments.md").write_text(md, encoding="utf-8")
    print(md)


def markdown(summary: dict, specs: list, runs: int) -> str:
    defaults = engine.DEFAULTS
    lines = [
        "# GA parameter study",
        "",
        "Generated by `python -m ml_training.experiments` (from `backend/`); do not edit by hand. "
        "The raw runs are in `experiments.csv`.",
        "",
        f"- {len(specs)} generated instances (seed set `experiments`, 40 and 50 tasks, every precedence shape), "
        f"GA seeds {', '.join(map(str, SEEDS))}; {runs} runs in total, every solution checked with `check_solution`.",
        "- One setting changed at a time; the others keep the defaults: "
        + ", ".join(f"{k} {v}" for k, v in defaults.items()) + ". In the generations study the stagnation "
        "limit equals max_generations.",
        "- Extra stations and fitness gap are measured against the best run of the whole study on the same "
        "instance (not a proven optimum). Best share = share of runs that reached that best station count.",
        "- Runtimes were measured with several runs in parallel: compare them with each other only.",
    ]
    for param, items in summary.items():
        lines += [
            "",
            f"## {param}",
            "",
            f"![{param}](experiment_{param}.svg)",
            "",
            "| value | runs | mean extra stations | best share | mean fitness gap | mean generations | mean seconds |",
            "|---|---|---|---|---|---|---|",
        ]
        lines += [
            f"| {s['value']:g} | {s['runs']} | {s['extra_stations']:.3f} | {100 * s['best_share']:.1f}% | "
            f"{s['fitness_gap']:.4f} | {s['generations']:.1f} | {s['seconds']:.3f} |"
            for s in items
        ]
    lines.append("")
    return "\n".join(lines)


if __name__ == "__main__":
    main()
