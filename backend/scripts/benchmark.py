"""IE benchmark workbook (task A.4.5). Research only, not part of the app. From backend/, with
requirements-research.txt installed (openpyxl, ortools):

    python scripts/benchmark.py [--batch-limit 20] [--rows S1_n20:tight,M2_n50:loose] [--out-dir DIR]
                                [--convert DIR]

Reads UALBP_benchmark_instances_with_parameters.xlsx (repository root) directly; no converter.
  - Parameters sheet: one row per instance and level (tight, medium, loose) with working time W, break time B,
    production P, and the formulas C = (W-B)/P and N_min = ROUNDUP(sum t / C). The workbook holds only the
    formulas, without cached values, so they are evaluated here and compared with the app's own values
    (ProblemInput.cycle_time and summarize().min_stations), together with the Tasks, Largest task time and
    Total work columns against the task sheets. Any difference stops the script.
  - One sheet per instance: Task, Time, Immediate predecessors ("none" or "1, 4").
  - L1_n100 and L2_n100 (100 tasks) are not solved: the API allows at most 50 tasks (D2). One POST /runs
    per sheet shows the 422 (in-process test client, throw-away SQLite database; the real database and
    backend/.env values are never used).
Every row is validated by the app's ProblemInput, so it is exactly what a user could enter.

Per row: N_min, LB (ga_quality.lower_bound), the CP-SAT optimum of the IE section 6 model or its best bound
(research/unfolded_u.py, with M = the greedy station count and the greedy solution as a hint), the GA with the
default settings (seeds 1, 2, 3, the server's 60 s limit), the greedy start alone (largest task first, decoded:
the D8 baseline), the straight-line GA (same seeds), and runtimes. Every solution is checked with
check_solution. Within a row the GAs run before CP-SAT, so a long CP-SAT solve cannot slow the GA timing.

CP-SAT is deterministic here (CP_SAT_SETTINGS): fixed random_seed, 8 workers with interleave_search, and a
limit on the number of interleaved batches (max_num_deterministic_batches) instead of wall-clock seconds, so
every result except the timing fields is the same on every run and machine. Why batches and not
max_deterministic_time: the deterministic-time readout varies a little between runs (60.76 to 61.10 on one row),
so a deterministic-time limit can stop one batch earlier or later; that changed one row's result once. Limit 20
batches: the hardest proved row (S2_n20 loose) needs 5; on the 50-task rows 20 batches are about 70 units of
deterministic time and 16 s. One worker is also deterministic but did not prove S2_n20 tight and M2_n50 tight
within 60 units of deterministic time.
Timing fields (vary between runs): every "seconds" and "seconds_mean", and cp_sat "deterministic_time" (a work
measure reported for information; see above). Every row is marked "source pending" until the IE students confirm where
the instances come from.

--convert DIR writes each row as a problem_input JSON file. These files are regenerated from the workbook and
are not committed.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import statistics
import sys
import tempfile
import time
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
sys.path.insert(0, str(BACKEND / "scripts"))

import openpyxl  # noqa: E402
from ga_quality import lower_bound  # noqa: E402

from app.ga import engine  # noqa: E402
from app.ga.decoder import decode  # noqa: E402
from app.ga.placement import check_solution  # noqa: E402
from app.ga.types import EPS, Instance  # noqa: E402
from app.schemas.problem import ProblemInput  # noqa: E402
from app.services.instance import summarize, to_instance  # noqa: E402
from research.unfolded_u import solve_unfolded  # noqa: E402

WORKBOOK = BACKEND.parent / "UALBP_benchmark_instances_with_parameters.xlsx"
PARAMETERS = "Parameters"
HEADER = ("Instance", "Tasks", "Largest task time", "Total work (sum t)", "Level", "working_time_per_day",
          "break_time_per_day", "production_per_day", "Cycle time C = (W-B)/P", "Min stations = ceil(sum t / C)")
TOO_LARGE = ("L1_n100", "L2_n100")
GA_SEEDS = (1, 2, 3)
GA_TIME_LIMIT_S = 60.0  # the server's limit
SOURCE = "source pending"
CP_SAT_SETTINGS = {"workers": 8, "interleave": True, "random_seed": 1}
BATCH_LIMIT = 20


def read_workbook(path: Path) -> tuple[list[dict], dict[str, list[tuple[str, float, list[str]]]], list[str]]:
    """(parameter rows, task sheets, free-text notes of the Parameters sheet)."""
    wb = openpyxl.load_workbook(path)  # formulas as text; the file has no cached values
    sheet = wb[PARAMETERS]
    header = tuple(c.value for c in sheet[1])
    if header != HEADER:
        raise ValueError(f"unexpected Parameters header: {header}")
    params, notes = [], []
    for r in range(2, sheet.max_row + 1):
        cells = [c.value for c in sheet[r]]
        if all(v is None for v in cells):
            continue
        if cells[0] is not None and all(v is None for v in cells[1:]):
            notes.append(str(cells[0]))
            continue
        params.append({"row": r, **dict(zip(HEADER, cells, strict=True))})

    tasks = {}
    for ws in wb.worksheets:
        if ws.title == PARAMETERS:
            continue
        if tuple(c.value for c in ws[1]) != ("Task", "Time", "Immediate predecessors"):
            raise ValueError(f"unexpected header in sheet {ws.title}")
        rows = []
        for task, task_time, preds in ws.iter_rows(min_row=2, values_only=True):
            if task is None:
                continue
            text = str(preds).strip().lower()
            pred_list = [] if text in ("none", "", "-") else [p.strip() for p in str(preds).split(",")]
            rows.append((str(task), float(task_time), pred_list))
        tasks[ws.title] = rows
    return params, tasks, notes


def payload(name: str, level: str, tasks: list[tuple[str, float, list[str]]], working: float, brk: float,
            production: int) -> dict:
    """The problem_input JSON (contracts/problem_input.schema.json) of one row."""
    return {
        "title": f"{name} {level}",
        "tasks": [{"name": t, "time": tt, "predecessors": p} for t, tt, p in tasks],
        "working_time_per_day": working,
        "break_time_per_day": brk,
        "production_per_day": production,
    }


def check_parameters(params: list[dict], tasks: dict) -> list[dict]:
    """Evaluate the sheet's formulas, compare with the app, and return the validated rows."""
    checked, problems = [], []
    for p in params:
        r, name = p["row"], p["Instance"]
        sheet = tasks.get(name)
        if sheet is None:
            problems.append(f"row {r}: no sheet named {name}")
            continue
        times = [t for _, t, _ in sheet]
        for column, actual in (("Tasks", len(sheet)), ("Largest task time", max(times)),
                               ("Total work (sum t)", sum(times))):
            if abs(p[column] - actual) > EPS:
                problems.append(f"row {r} {name}: {column} is {p[column]}, the sheet gives {actual}")
        c_formula, n_formula = f"=(F{r}-G{r})/H{r}", f"=ROUNDUP(D{r}/I{r},0)"
        if (p[HEADER[8]], p[HEADER[9]]) != (c_formula, n_formula):
            problems.append(f"row {r} {name}: formulas {p[HEADER[8]]!r}, {p[HEADER[9]]!r} are not the expected ones")
            continue
        w, b, prod = p["working_time_per_day"], p["break_time_per_day"], p["production_per_day"]
        sheet_c = (w - b) / prod  # =(F-G)/H
        sheet_n = math.ceil(p["Total work (sum t)"] / sheet_c)  # =ROUNDUP(D/I,0); D/I > 0, so ROUNDUP = ceil
        problem = ProblemInput.model_validate(payload(name, p["Level"], sheet, w, b, prod))
        app_c, app_n = problem.cycle_time, summarize(problem).min_stations
        if abs(app_c - sheet_c) > EPS or app_n != sheet_n:
            problems.append(f"row {r} {name} {p['Level']}: sheet C={sheet_c}, N_min={sheet_n}; "
                            f"app C={app_c}, N_min={app_n}")
        checked.append({"name": name, "level": p["Level"], "row": r, "problem": problem,
                        "sheet_c": sheet_c, "sheet_n_min": sheet_n, "app_c": app_c, "app_n_min": app_n})
    if problems:
        raise SystemExit("Parameters sheet does not match:\n  " + "\n  ".join(problems))
    return checked


def api_rejects(tasks: dict) -> list[dict]:
    """One POST /runs per sheet over 50 tasks, against an in-process app on a throw-away database."""
    if "app.config" in sys.modules:
        raise RuntimeError("app.config is already loaded, so the throw-away database cannot be set; "
                           "call api_rejects before anything imports app.main or app.config")
    os.environ["DATABASE_URL"] = f"sqlite:///{tempfile.mkdtemp()}/benchmark.db"  # set before the app loads,
    os.environ["SUPABASE_URL"] = ""  # so backend/.env cannot override them (load_dotenv never overrides)
    os.environ["RUN_EXECUTOR"] = "inline"
    os.environ["RATE_LIMIT_RUNS_PER_MINUTE"] = "0"
    from fastapi.testclient import TestClient

    from app.main import app

    client = TestClient(app)  # no `with`: the start-up hooks (database clean-up) do not run
    results = []
    for name in TOO_LARGE:
        sheet = tasks[name]
        largest = max(t for _, t, _ in sheet)
        # the workbook has no parameters for these sheets; the "tight" placeholder rule (W = largest task) is used
        response = client.post("/runs", json=payload(name, "tight", sheet, largest, 0, 1))
        results.append({"name": name, "tasks": len(sheet), "status": response.status_code, "body": response.json()})
    return results


def _stations(outcome) -> list[list[str]]:  # noqa: ANN001
    return [[p.name for p in s] for s in outcome.stations]


def _ga(inst: Instance, straight: bool) -> dict:
    counts, seconds = [], []
    for seed in GA_SEEDS:
        started = time.perf_counter()
        outcome = engine.solve(inst, {}, seed=seed, time_limit_s=GA_TIME_LIMIT_S, straight=straight)
        seconds.append(time.perf_counter() - started)
        stations = _stations(outcome)
        if check_solution(inst, stations, straight):
            raise AssertionError(f"GA (straight={straight}, seed {seed}) returned an invalid solution")
        counts.append(len(stations))
    return {"counts": counts, "mean": round(statistics.mean(counts), 2), "best": min(counts),
            "seconds_mean": round(statistics.mean(seconds), 3)}


def solve_row(row: dict, batch_limit: int) -> dict:
    inst = to_instance(row["problem"])
    started = time.perf_counter()
    greedy = decode(inst, engine.greedy_chromosome(inst))
    greedy_seconds = time.perf_counter() - started
    if check_solution(inst, greedy):
        raise AssertionError("greedy start is invalid")
    ga, straight_ga = _ga(inst, straight=False), _ga(inst, straight=True)  # before CP-SAT, see above
    cp = solve_unfolded(inst, max_stations=len(greedy), hint=greedy, batch_limit=batch_limit,
                        **CP_SAT_SETTINGS)
    if cp.status not in ("optimal", "feasible") or check_solution(inst, cp.stations):
        raise AssertionError(f"CP-SAT gave no valid solution ({cp.status})")
    result = {
        "name": row["name"], "level": row["level"], "n": len(inst.order), "C": row["app_c"],
        "n_min": row["app_n_min"], "lb": lower_bound(inst),
        "cp_sat": {"stations": cp.num_stations, "bound": cp.bound, "proved_optimal": cp.status == "optimal",
                   "batch_limit": batch_limit, "deterministic_time": round(cp.deterministic_seconds, 4),
                   **CP_SAT_SETTINGS, "seconds": round(cp.seconds, 2)},
        "greedy": {"stations": len(greedy), "seconds": round(greedy_seconds, 4)},
        "ga": ga,
        "straight_ga": straight_ga,
        "source": SOURCE,
    }
    if result["ga"]["best"] < cp.bound or result["greedy"]["stations"] < cp.bound:
        raise AssertionError("a heuristic beat a proven lower bound: the model or a solver is wrong")
    return result


def table(rows: list[dict]) -> str:
    head = ("| Instance | Level | n | C | N_min | LB | CP-SAT (bound) | Proved | GA mean | GA best | Greedy "
            "| Straight GA mean | Straight GA best | CP-SAT s | GA s | Straight s | Source |")
    lines = [head, "|" + "---|" * 17]
    for r in rows:
        cp, ga, sg = r["cp_sat"], r["ga"], r["straight_ga"]
        best = f"{cp['stations']}" if cp["proved_optimal"] else f"{cp['stations']} ({cp['bound']})"
        lines.append(
            f"| {r['name']} | {r['level']} | {r['n']} | {r['C']:g} | {r['n_min']} | {r['lb']} | {best} "
            f"| {'yes' if cp['proved_optimal'] else 'no'} | {ga['mean']:g} | {ga['best']} | {r['greedy']['stations']} "
            f"| {sg['mean']:g} | {sg['best']} | {cp['seconds']:.2f} | {ga['seconds_mean']:.2f} "
            f"| {sg['seconds_mean']:.2f} | {r['source']} |"
        )
    return "\n".join(lines)


def run(batch_limit: int = BATCH_LIMIT, only: set[str] | None = None, convert: Path | None = None,
        workbook: Path = WORKBOOK) -> dict:
    """Entry point for other scripts (A.4.6): returns the checks, the 422 responses and the solved rows."""
    params, tasks, notes = read_workbook(workbook)
    checked = check_parameters(params, tasks)
    if convert:
        convert.mkdir(parents=True, exist_ok=True)
        for row in checked:
            out = convert / f"{row['name']}_{row['level']}.json"
            out.write_text(json.dumps(row["problem"].model_dump(exclude_defaults=True), indent=1) + "\n")
    rejected = api_rejects(tasks)
    rows = []
    for row in checked:
        if only and f"{row['name']}:{row['level']}" not in only:
            continue
        rows.append(solve_row(row, batch_limit))
        print(f"done {row['name']} {row['level']}", file=sys.stderr, flush=True)
    return {
        "workbook": workbook.name,
        "notes": notes,
        "parameter_checks": [{k: v for k, v in r.items() if k != "problem"} for r in checked],
        "rejected_over_50_tasks": rejected,
        "rows": rows,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--batch-limit", type=int, default=BATCH_LIMIT,
                        help=f"CP-SAT interleaved batches per row (default {BATCH_LIMIT})")
    parser.add_argument("--rows", help="only these rows, e.g. S1_n20:tight,M2_n50:loose")
    parser.add_argument("--out-dir", type=Path, help="write benchmark.json and benchmark_table.md here")
    parser.add_argument("--convert", type=Path, help="write each row as problem_input JSON here (not committed)")
    args = parser.parse_args()
    only = set(args.rows.split(",")) if args.rows else None
    result = run(args.batch_limit, only, args.convert)

    print(f"Parameters sheet: {len(result['parameter_checks'])} rows; C and N_min match the app on every row.")
    for note in result["notes"]:
        print(f"Note in the sheet: {note}")
    for rej in result["rejected_over_50_tasks"]:
        print(f"POST /runs with {rej['name']} ({rej['tasks']} tasks): HTTP {rej['status']} {json.dumps(rej['body'])}")
    print(table(result["rows"]))
    if args.out_dir:
        args.out_dir.mkdir(parents=True, exist_ok=True)
        (args.out_dir / "benchmark.json").write_text(json.dumps(result, indent=1) + "\n")
        (args.out_dir / "benchmark_table.md").write_text(table(result["rows"]) + "\n")


if __name__ == "__main__":
    main()
