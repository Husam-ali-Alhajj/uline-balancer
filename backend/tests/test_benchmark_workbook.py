"""The IE benchmark workbook is read directly and its Parameters sheet matches the app (task A.4.5).

Research only: skipped without requirements-research.txt (openpyxl, ortools), as in CI.
The full benchmark table: python scripts/make_results.py --table benchmark (docs/results/benchmark.md).
"""

import sys
from pathlib import Path

import pytest

pytest.importorskip("openpyxl")
pytest.importorskip("ortools")

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import benchmark  # noqa: E402


def test_parameters_sheet_matches_the_app_and_every_row_is_valid_input():
    params, tasks, _ = benchmark.read_workbook(benchmark.WORKBOOK)
    checked = benchmark.check_parameters(params, tasks)  # raises if C, N_min or a column differs
    assert len(checked) == 24  # 8 instances x 3 levels
    assert {r["name"] for r in checked} == {"S1_n20", "S2_n20", "S3_n20", "S4_n20", "S5_n20",
                                            "M1_n50", "M2_n50", "M3_n50"}
    assert all(r["sheet_n_min"] == r["app_n_min"] for r in checked)


def test_sheets_over_50_tasks_are_not_in_the_parameters_sheet():
    params, tasks, _ = benchmark.read_workbook(benchmark.WORKBOOK)
    assert all(len(tasks[name]) == 100 for name in benchmark.TOO_LARGE)
    assert not {p["Instance"] for p in params} & set(benchmark.TOO_LARGE)


def test_api_rejects_the_100_task_sheet_with_the_50_task_rule(client):
    _, tasks, _ = benchmark.read_workbook(benchmark.WORKBOOK)
    sheet = tasks["L1_n100"]
    largest = max(t for _, t, _ in sheet)
    response = client.post("/runs", json=benchmark.payload("L1_n100", "tight", sheet, largest, 0, 1))
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "tasks"
