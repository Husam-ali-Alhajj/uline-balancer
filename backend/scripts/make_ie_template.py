"""Writes scripts/ie_template.xlsx, the workbook the IE students fill in for compare_ie.py. From backend/:

    python scripts/make_ie_template.py

Needs openpyxl (requirements-research.txt). The sample is the IE formulas document example, section 8
(contracts/examples/eight_task_input.json), with the document's own solution in "their_station".
"""

from __future__ import annotations

import json
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font

BACKEND = Path(__file__).resolve().parents[1]
EXAMPLE = BACKEND.parent / "contracts" / "examples" / "eight_task_input.json"
OUT = Path(__file__).resolve().parent / "ie_template.xlsx"

TASK_HEADER = ["name", "time", "predecessors", "their_station"]
LINE_HEADER = ["setting", "value", "unit"]
# IE formulas document, section 8: A+D, B+C, E+F, G+H
IE_STATIONS = {"A": 1, "D": 1, "B": 2, "C": 2, "E": 3, "F": 3, "G": 4, "H": 4}

NOTES = [
    "How to fill in this workbook (one assembly process per file)",
    "",
    "Sheet 'Tasks', one row per task, starting at row 2:",
    "  name: unique, at most 40 characters (A, B, ... or a short label).",
    "  time: the task time in MINUTES, greater than 0.",
    "  predecessors: tasks that must be finished first, separated by commas, e.g. 'A, B'. Empty if none.",
    "  their_station (optional): the station number of your own solution (1, 2, 3, ...).",
    "    Fill it for every task, or leave the whole column empty to run the GA only.",
    "",
    "Sheet 'Line', column 'value':",
    "  working_time_per_day: minutes per day (e.g. 480 for 8 hours).",
    "  break_time_per_day: minutes per day, 0 or more, smaller than the working time.",
    "  production_per_day: units per day, a whole number of 1 or more.",
    "  Cycle time C = (working_time_per_day - break_time_per_day) / production_per_day.",
    "",
    "Limits (the same checks as the web app):",
    "  at most 50 tasks; no task may be its own predecessor; no cycles in the precedences;",
    "  every task time <= cycle time; cycle time <= total of all task times.",
    "",
    "Then, from backend/:  python scripts/compare_ie.py <your file>.ie-data.xlsx [--seed 42]",
    "Real factory data: name the file '<something>.ie-data.xlsx' and keep it in backend/ie_data/",
    "(both are ignored by git). Never commit real data.",
]


def main() -> None:
    example = json.loads(EXAMPLE.read_text(encoding="utf-8"))
    wb = Workbook()

    tasks = wb.active
    tasks.title = "Tasks"
    tasks.append(TASK_HEADER)
    for task in example["tasks"]:
        tasks.append([task["name"], task["time"], ", ".join(task["predecessors"]), IE_STATIONS[task["name"]]])

    line = wb.create_sheet("Line")
    line.append(LINE_HEADER)
    line.append(["working_time_per_day", example["working_time_per_day"], "minutes per day"])
    line.append(["break_time_per_day", example["break_time_per_day"], "minutes per day"])
    line.append(["production_per_day", example["production_per_day"], "units per day"])

    notes = wb.create_sheet("Notes")
    for text in NOTES:
        notes.append([text])

    for sheet in (tasks, line):
        for cell in sheet[1]:
            cell.font = Font(bold=True)
    notes["A1"].font = Font(bold=True)
    for sheet, widths in ((tasks, [14, 10, 20, 14]), (line, [24, 10, 18]), (notes, [100])):
        for column, width in zip("ABCD", widths, strict=False):
            sheet.column_dimensions[column].width = width

    wb.save(OUT)
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
