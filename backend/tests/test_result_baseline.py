"""The run result carries the D8 baseline (AI-F6); a baseline failure never breaks the result."""

import logging

from helpers import load_example

from app.ga import baseline as baseline_heuristic
from app.schemas.problem import ProblemInput
from app.services import solver


def _six_task():
    return ProblemInput.model_validate(load_example("six_task_input.json"))


def test_six_task_result_has_the_baseline():
    result = solver.solve_problem(_six_task())
    assert result.baseline is not None
    assert result.baseline.model_dump() == {"name": "Largest task first", "num_stations": 3, "efficiency": 0.9583}
    # The GA starts from the baseline's chromosome, so it never uses more stations (docs/GA_DESIGN.md).
    assert result.solution.num_stations <= result.baseline.num_stations


def test_baseline_failure_leaves_null_and_keeps_the_result(monkeypatch, caplog):
    def broken(instance):
        raise RuntimeError("baseline broke")

    monkeypatch.setattr(baseline_heuristic, "solve_baseline", broken)
    with caplog.at_level(logging.WARNING, logger="app.services.solver"):
        result = solver.solve_problem(_six_task())
    assert result.baseline is None
    assert result.solution.num_stations == 3
    assert "baseline heuristic failed" in caplog.text


def test_infeasible_baseline_leaves_null(monkeypatch):
    monkeypatch.setattr(baseline_heuristic, "solve_baseline", lambda instance: [list(instance.order)])
    assert solver.solve_problem(_six_task()).baseline is None
