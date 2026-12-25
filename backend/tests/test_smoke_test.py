"""The smoke test's result comparison (scripts/smoke_test.py): what-if advice may differ, nothing else may."""

import copy
import sys
from pathlib import Path

import pytest
from helpers import load_example

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from smoke_test import _comparable, _first_difference, _what_if_present  # noqa: E402

EXPECTED = load_example("six_task_result.json")


def _difference(actual: dict) -> str:
    return _first_difference(_comparable(actual), _comparable(EXPECTED))


@pytest.fixture
def actual() -> dict:
    return copy.deepcopy(EXPECTED)


def test_what_if_text_and_data_are_ignored(actual):
    table = actual["recommendations"][0]
    assert table["code"] == "WHATIF_TABLE"
    table.update(message="Changes to working time and production were not checked. The time limit was reached, so "
                         "this check was limited.", triggered_by="0 GA re-runs.", data=None)
    actual["recommendations"].insert(1, {**table, "code": "MOVE_TASK", "station": 2})
    assert _difference(actual) == ""
    assert _what_if_present(actual) == (True, "WHATIF_TABLE found, limited by the time budget")


def test_everything_else_is_still_compared_exactly(actual):
    actual["recommendations"][-1]["message"] += "!"
    assert "recommendations" in _difference(actual)
    actual = copy.deepcopy(EXPECTED)
    del actual["recommendations"][-1]
    assert "recommendations" in _difference(actual)
    actual = copy.deepcopy(EXPECTED)
    actual["metrics"]["efficiency"] = 0.9
    assert _difference(actual).startswith("result.metrics.efficiency")


def test_missing_what_if_advice_is_reported(actual):
    assert _what_if_present(actual) == (True, "WHATIF_TABLE found")
    del actual["recommendations"][0]
    assert _difference(actual) == ""
    assert _what_if_present(actual) == (False, "no WHATIF_TABLE")
