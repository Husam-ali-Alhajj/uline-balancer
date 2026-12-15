"""Compare the GA with the IE students' own line balance, on their real data, locally. From backend/:

    python scripts/compare_ie.py <file.xlsx> [--seed 42]

The workbook follows scripts/ie_template.xlsx (make it again with scripts/make_ie_template.py). The input is
checked with the API's own model (ProblemInput) and solved with the API's own solver (solve_problem), so the
result is the one the web app would give; no server and no database are used. If the "their_station" column
is filled, that solution is checked with check_solution and measured with compute_metrics (MASTER.md section 5).

Prints a side-by-side table and saves it as <file>.compare.csv next to the input. Real factory data: keep the
files in backend/ie_data/ or name them *.ie-data.xlsx; both, and every *.compare.csv, are ignored by git.
Reading .xlsx needs openpyxl (requirements-research.txt).
"""

from __future__ import annotations

import argparse
import csv
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pydantic import ValidationError  # noqa: E402

from app.ga.metrics import compute_metrics  # noqa: E402
from app.ga.placement import check_solution, place_station  # noqa: E402
from app.ga.types import Instance  # noqa: E402
from app.schemas.problem import ProblemInput  # noqa: E402
from app.services.instance import summarize, to_instance  # noqa: E402
from app.services.solver import SolverError, solve_problem  # noqa: E402

LINE_SETTINGS = ("working_time_per_day", "break_time_per_day", "production_per_day")
FIRST_DATA_ROW = 2  # row 1 of every sheet is the header


class InputError(Exception):
    """The workbook cannot be used; `problems` are readable messages for the user."""

    def __init__(self, problems: list[str]) -> None:
        super().__init__("\n".join(problems))
        self.problems = problems


@dataclass
class Workbook:
    payload: dict  # a ProblemInput body, as the API receives it
    rows: list[int]  # Excel row of each task, in order
    their_station: list[object]  # raw "their_station" cell of each task (None when empty)


@dataclass
class Evaluation:
    stations: list[list[str]]
    valid: bool
    problems: list[str]
    loads: list[float]
    metrics: object  # app.ga.metrics.Metrics, or None when not every task has a station


# ---- reading the workbook (needs openpyxl) ----

def _text(value: object) -> str:
    """A cell as text; a whole number typed as 3 or 3.0 becomes '3', so numbered tasks work."""
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return str(value).strip()


def read_workbook(path: Path) -> Workbook:
    from openpyxl import load_workbook

    try:
        wb = load_workbook(path, read_only=True, data_only=True)
    except Exception as exc:  # a missing, locked or non-xlsx file: say so instead of a traceback
        raise InputError([f"cannot open {path.name}: {exc}"]) from exc
    missing = [name for name in ("Tasks", "Line") if name not in wb.sheetnames]
    if missing:
        raise InputError([f"sheet '{name}' is missing (see scripts/ie_template.xlsx)" for name in missing])

    task_rows = list(wb["Tasks"].iter_rows(values_only=True))
    header = [_text(h).lower() for h in (task_rows[0] if task_rows else ())]
    absent = [h for h in ("name", "time", "predecessors") if h not in header]
    if absent:
        raise InputError([f"sheet 'Tasks': column '{h}' is missing in row 1" for h in absent])
    col = {h: header.index(h) for h in header if h}

    def cell(row: tuple, name: str) -> object:
        i = col.get(name)
        return row[i] if i is not None and i < len(row) else None

    tasks, rows, theirs = [], [], []
    for number, row in enumerate(task_rows[1:], start=FIRST_DATA_ROW):
        if all(v is None or _text(v) == "" for v in row):
            continue
        preds = [p.strip() for p in _text(cell(row, "predecessors")).split(",") if p.strip()]
        time = cell(row, "time")
        tasks.append({"name": _text(cell(row, "name")), "time": time if time is not None else "", "predecessors": preds})
        rows.append(number)
        theirs.append(cell(row, "their_station"))

    line, problems = {}, []
    for row in wb["Line"].iter_rows(min_row=FIRST_DATA_ROW, values_only=True):
        if row and _text(row[0]) in LINE_SETTINGS:
            line[_text(row[0])] = row[1] if len(row) > 1 else None
    for name in LINE_SETTINGS:
        if line.get(name) is None:
            problems.append(f"sheet 'Line': '{name}' has no value")
    wb.close()
    if problems:
        raise InputError(problems)
    return Workbook(payload={"tasks": tasks, **line}, rows=rows, their_station=theirs)


# ---- validation and evaluation (no openpyxl) ----

def _where(loc: tuple, rows: list[int]) -> str:
    """An API error location as a place in the workbook: ('tasks', 2, 'time') -> "Tasks row 4, time"."""
    if loc and loc[0] == "tasks":
        if len(loc) > 1 and isinstance(loc[1], int) and loc[1] < len(rows):
            return f"Tasks row {rows[loc[1]]}, {loc[2] if len(loc) > 2 else 'task'}"
        return "Tasks"
    if loc and loc[0] in LINE_SETTINGS:
        return f"Line, {loc[0]}"
    return ".".join(str(part) for part in loc) or "input"


def validate(wb: Workbook, seed: int) -> ProblemInput:
    """The API's own validation (POST /runs), with errors that point at rows of the workbook."""
    try:
        return ProblemInput.model_validate(wb.payload | {"ga_settings": {"seed": seed}})
    except ValidationError as exc:
        problems = [
            f"{_where(tuple(err['loc']), wb.rows)}: {str(err['msg']).removeprefix('Value error, ')}"
            for err in exc.errors()
        ]
        raise InputError(problems) from exc


def their_stations(problem: ProblemInput, raw: list[object], rows: list[int]) -> list[list[str]] | None:
    """The students' solution as station lists (station k = number k), or None if the column is empty.

    A task left empty or a skipped number stays in, so check_solution reports it ("not assigned", "empty").
    """
    if all(v is None or _text(v) == "" for v in raw):
        return None
    numbers: dict[str, int] = {}
    problems = []
    for task, value, row in zip(problem.tasks, raw, rows, strict=True):
        if value is None or _text(value) == "":
            continue
        text = _text(value)
        if not text.isdigit() or int(text) < 1:
            problems.append(f"Tasks row {row}, their_station: '{text}' is not a station number (1, 2, 3, ...)")
        else:
            numbers[task.name] = int(text)
    if problems:
        raise InputError(problems)
    count = max(numbers.values())
    return [[t.name for t in problem.tasks if numbers.get(t.name) == k] for k in range(1, count + 1)]


def evaluate(instance: Instance, stations: list[list[str]], min_stations: int) -> Evaluation:
    problems = check_solution(instance, stations)
    every_task = sum(len(s) for s in stations) == len(instance.times)
    loads = [sum(instance.times[name] for name in s) for s in stations]
    metrics = compute_metrics(instance.cycle_time, loads, min_stations) if every_task else None
    return Evaluation(stations, not problems, problems, loads, metrics)


def _ordered(instance: Instance, stations: list[list[str]]) -> list[str]:
    """Each station as 'A, D' in its U-line order (front tasks, then back), or input order if infeasible."""
    out, assigned = [], set()
    for tasks in stations:
        placed = place_station(instance, tasks, assigned)
        out.append(", ".join(f"{p.name} ({p.side})" for p in placed) if placed else ", ".join(tasks))
        assigned.update(tasks)
    return out


def table(instance: Instance, ga: Evaluation, theirs: Evaluation | None) -> list[list[str]]:
    def pct(x: float) -> str:
        return f"{100 * x:.1f}%"

    def column(e: Evaluation | None) -> list[str]:
        if e is None:
            return ["(not given)"] * 6
        m = e.metrics
        valid = "yes" if e.valid else "no: " + "; ".join(e.problems)
        if m is None:
            return [str(len(e.stations)), "-", "-", "-", "-", valid]
        idle = ", ".join(f"{instance.cycle_time - load:g}" for load in e.loads)
        return [str(len(e.stations)), pct(m.efficiency), pct(m.balance_delay), f"{m.smoothness_index:g}", idle, valid]

    labels = ["stations", "efficiency", "balance delay", "smoothness index", "idle per station (min)", "valid"]
    rows = [["", "GA", "their solution"]]
    rows += [[label, a, b] for label, a, b in zip(labels, column(ga), column(theirs), strict=True)]
    ga_lists = _ordered(instance, ga.stations)
    their_lists = _ordered(instance, theirs.stations) if theirs else []
    for k in range(max(len(ga_lists), len(their_lists))):
        rows.append([f"station {k + 1}",
                     ga_lists[k] if k < len(ga_lists) else "",
                     their_lists[k] if k < len(their_lists) else ""])
    return rows


def compare(wb: Workbook, seed: int) -> tuple[list[str], list[list[str]]]:
    """Returns the heading lines and the table. Raises InputError for an unusable workbook."""
    problem = validate(wb, seed)
    stations = their_stations(problem, wb.their_station, wb.rows)
    instance = to_instance(problem)
    summary = summarize(problem)
    try:
        result = solve_problem(problem)
    except SolverError as exc:
        raise InputError([f"the GA failed: {exc}"]) from exc
    ga = evaluate(instance, [[t.name for t in s.tasks] for s in result.solution.stations], summary.min_stations)
    theirs = None if stations is None else evaluate(instance, stations, summary.min_stations)
    heading = [
        f"tasks: {summary.task_count}, total work content: {summary.total_work_content:g} min, "
        f"cycle time C: {summary.cycle_time:g} min, minimum stations N_min: {summary.min_stations}",
        f"GA seed: {result.ga.seed}, generations: {result.ga.generations_run}, stop: {result.ga.stop_reason}",
    ]
    return heading, table(instance, ga, theirs)


def _print(heading: list[str], rows: list[list[str]]) -> None:
    widths = [max(len(r[i]) for r in rows) for i in range(3)]
    for line in heading:
        print(line)
    print()
    for n, r in enumerate(rows):
        print("  ".join(v.ljust(w) for v, w in zip(r, widths, strict=True)).rstrip())
        if n == 0:
            print("  ".join("-" * w for w in widths))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("file", type=Path)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    try:
        heading, rows = compare(read_workbook(args.file), args.seed)
    except InputError as exc:
        print(f"{args.file.name} cannot be used:", file=sys.stderr)
        for line in exc.problems:
            print(f"  - {line}", file=sys.stderr)
        return 1
    _print(heading, rows)
    out = args.file.with_name(args.file.name.removesuffix(".xlsx") + ".compare.csv")
    with out.open("w", newline="", encoding="utf-8-sig") as f:  # utf-8-sig: Excel opens it correctly
        writer = csv.writer(f)
        writer.writerows([[line] for line in heading] + [[]] + rows)
    print(f"\nsaved {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
