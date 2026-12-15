"""scripts/compare_ie.py: the IE students' comparison of their own solution with the GA."""

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import compare_ie  # noqa: E402

EIGHT = json.loads(
    (Path(__file__).resolve().parents[2] / "contracts" / "examples" / "eight_task_input.json").read_text()
)
IE_SOLUTION = {"A": 1, "D": 1, "B": 2, "C": 2, "E": 3, "F": 3, "G": 4, "H": 4}


def _workbook(stations: dict, **changes) -> compare_ie.Workbook:
    payload = {k: EIGHT[k] for k in ("tasks", "working_time_per_day", "break_time_per_day", "production_per_day")}
    payload = json.loads(json.dumps(payload)) | changes
    return compare_ie.Workbook(
        payload=payload,
        rows=list(range(2, 2 + len(payload["tasks"]))),
        their_station=[stations.get(t["name"]) for t in payload["tasks"]],
    )


def _row(rows: list[list[str]], label: str) -> list[str]:
    return next(r for r in rows if r[0] == label)


def test_ie_document_solution_matches_the_ga_on_the_eight_task_example():
    _, rows = compare_ie.compare(_workbook(IE_SOLUTION), seed=42)
    assert _row(rows, "stations")[1:] == ["4", "4"]
    assert _row(rows, "efficiency")[1:] == ["97.5%", "97.5%"]
    assert _row(rows, "valid")[1:] == ["yes", "yes"]
    assert _row(rows, "station 1")[2] == "A (front), D (back)"


def test_an_infeasible_solution_is_reported_with_its_reason():
    # C before B in station 1: neither all predecessors nor all successors of C are assigned
    bad = IE_SOLUTION | {"C": 1, "A": 2, "D": 2}
    _, rows = compare_ie.compare(_workbook(bad), seed=42)
    valid = _row(rows, "valid")[2]
    assert valid.startswith("no: ") and "station 1 violates the U-line precedence rule" in valid
    assert _row(rows, "valid")[1] == "yes"  # the GA's own solution is still checked and valid


def test_a_missing_station_is_not_assigned_and_has_no_metrics():
    partial = {k: v for k, v in IE_SOLUTION.items() if k != "H"}
    _, rows = compare_ie.compare(_workbook(partial), seed=42)
    assert "task 'H' is not assigned" in _row(rows, "valid")[2]
    assert _row(rows, "efficiency")[2] == "-"


def test_empty_their_station_column_runs_the_ga_only():
    _, rows = compare_ie.compare(_workbook({}), seed=42)
    assert _row(rows, "stations")[1:] == ["4", "(not given)"]


def test_input_errors_use_the_api_rules_and_point_at_workbook_rows():
    tasks = json.loads(json.dumps(EIGHT["tasks"]))
    tasks[1]["time"] = 11  # B, Excel row 3: longer than the cycle time 10
    tasks[2]["predecessors"] = ["Z"]  # C, Excel row 4
    with pytest.raises(compare_ie.InputError) as caught:
        compare_ie.compare(_workbook({}, tasks=tasks), seed=42)
    text = "\n".join(caught.value.problems)
    assert "Tasks row 4, predecessors: task 'C' has unknown predecessor 'Z'" in text
    assert "Tasks row 3" in text and "cycle time" in text


def test_a_station_that_is_not_a_number_is_an_input_error():
    with pytest.raises(compare_ie.InputError, match="Tasks row 2, their_station: 'one'"):
        compare_ie.compare(_workbook(IE_SOLUTION | {"A": "one"}), seed=42)


def test_template_round_trip(tmp_path, monkeypatch):
    pytest.importorskip("openpyxl")  # research-only dependency, as in test_benchmark_workbook.py
    import make_ie_template

    monkeypatch.setattr(make_ie_template, "OUT", tmp_path / "t.xlsx")
    make_ie_template.main()
    wb = compare_ie.read_workbook(tmp_path / "t.xlsx")
    assert wb.payload["production_per_day"] == 48 and len(wb.payload["tasks"]) == 8
    _, rows = compare_ie.compare(wb, seed=42)
    assert _row(rows, "efficiency")[1:] == ["97.5%", "97.5%"]
