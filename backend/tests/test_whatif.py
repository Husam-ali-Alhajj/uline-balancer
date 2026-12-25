"""What-if recommendations (services/whatif.py) on small lines whose answer is known by hand."""

import logging
import time
from dataclasses import replace

import pytest
from helpers import instance_from_input, load_example, make_instance

from app import config
from app.ga.exact import solve_exact
from app.ga.metrics import compute_metrics
from app.ga.placement import check_solution
from app.schemas.problem import ProblemInput
from app.services import solver, whatif

WHAT_IF_CODES = {"WHATIF_TABLE", "SPLIT_TASK", "MOVE_TASK", "EXTRA_OPERATORS_EXPLAINED"}

# Three 6-minute tasks at C = 10 (100 min, 10 units): no two fit together, so 3 operators; N_min = ceil(18/10) = 2.
# 20% more time gives C = 12: two tasks fit, so 2 operators and 18/24 = 75% instead of 18/30 = 60%.
# One task split into 3 + 3: 6 + 3 and 3 + 6 fit, so 2 operators.
THREE_BIG = make_instance([("A", 6, []), ("B", 6, ["A"]), ("C", 6, ["B"])], 10)


def _recommend(instance, stations, working, production, budget=30.0, breaks=0.0):
    assert check_solution(instance, stations) == []
    recs = whatif.what_if_recommendations(instance, stations, working, breaks, production, budget)
    return {r.code: r for r in recs}


def _solve_example(name, monkeypatch, budget=30.0):
    monkeypatch.setattr(config, "WHATIF_BUDGET_SECONDS", budget)
    return solver.solve_problem(ProblemInput.model_validate(load_example(name)))


# ---- WHATIF_TABLE ----


def test_table_recommends_the_change_that_saves_an_operator():
    recs = _recommend(THREE_BIG, [["A"], ["B"], ["C"]], 100, 10)
    table = recs["WHATIF_TABLE"]
    # -20% time (C = 8) also reaches 75% with 3 operators; fewer operators wins the tie
    assert table.message == (
        "Increasing working time from 100 to 120 min saves 1 operator and raises efficiency from 60.0% to 75.0%.")
    rows = table.data["rows"]
    assert rows[0] == {"changed": "now", "best": False, "working_time": 100, "production": 10, "cycle_time": 10,
                       "operators": 3, "efficiency": 0.6, "balance_delay": 0.4, "total_idle_time": 12}
    assert [row for row in rows if row["best"]] == [
        {"changed": "working_time", "best": True, "working_time": 120, "production": 10, "cycle_time": 12,
         "operators": 2, "efficiency": 0.75, "balance_delay": 0.25, "total_idle_time": 6}]


def test_table_says_when_going_further_adds_idle_time():
    # Four 5.5-minute tasks. C = 10: one per operator. C = 11: two per operator, no idle time. C = 12: 2 min idle.
    inst = make_instance([(n, 5.5, []) for n in "ABCD"], 10)
    table = _recommend(inst, [["A"], ["B"], ["C"], ["D"]], 100, 10)["WHATIF_TABLE"]
    assert table.message == (
        "Increasing working time from 100 to 110 min saves 2 operators and raises efficiency from 55.0% to 100.0%; "
        "going further adds idle time.")


def test_a_very_small_gain_is_not_recommended():
    now = whatif.Row("now", 100, 10, 10, 3, 0.900, 0.100, 3)
    better = whatif.Row("working_time", 90, 10, 9, 3, 0.905, 0.095, 2.5)
    assert whatif._table_message(now, [better]) == (
        "Your current settings are fine: the best tested change only raises efficiency from 90.0% to 90.5%.")
    same = replace(better, efficiency=0.900)
    assert "already the best" in whatif._table_message(now, [same])  # a tie is no reason to change


@pytest.mark.parametrize(
    ("name", "operators", "efficiency"),
    [("six_task_input.json", 3, "95.8%"), ("eight_task_input.json", 4, "97.5%")],
)
def test_contract_examples_cannot_be_improved(name, operators, efficiency, monkeypatch):
    # Both lines are at N_min, and 20% more cycle time is not enough to save an operator:
    # 23 min needs C >= 11.5 for 2 operators, 39 min needs C >= 13 for 3.
    result = _solve_example(name, monkeypatch)
    assert result.solution.num_stations == operators
    codes = [r.code for r in result.recommendations]
    assert codes == ["WHATIF_TABLE", "MIN_STATIONS_REACHED", "WELL_BALANCED"]  # what-if first, the rest kept
    table = result.recommendations[0]
    assert table.message == (
        f"Your current settings are already the best of the tested changes (efficiency {efficiency}).")
    assert len(table.data.rows) == 9
    assert [row.changed for row in table.data.rows if row.best] == ["now"]
    assert all(r.data is None for r in result.recommendations[1:])


@pytest.mark.parametrize("name", ["six_task_input.json", "eight_task_input.json"])
def test_every_table_row_is_the_proven_optimum_on_the_contract_examples(name):
    data = load_example(name)
    inst = instance_from_input(data)
    rows, skipped = whatif._table_rows(whatif._QuickGA(30), inst, [], data["working_time_per_day"], 0,
                                       data["production_per_day"])
    assert len(rows) == 8 and not skipped
    total = sum(inst.times.values())
    for row in rows:
        cycle = row.working_time / row.production
        exact = solve_exact(replace(inst, cycle_time=cycle))
        assert exact.status == "optimal" and row.operators == exact.num_stations
        assert row.efficiency == pytest.approx(total / (row.operators * cycle), abs=1e-4)
        assert row.balance_delay == pytest.approx(1 - row.efficiency, abs=2e-4)
        assert row.total_idle_time == pytest.approx(row.operators * cycle - total, abs=1e-3)


def test_table_skips_invalid_inputs_and_uses_the_break_time():
    # C = (110 - 10) / 10 = 10. -10% time: (99 - 10) / 10 = 8.9; -20%: 7.8, shorter than the 8-minute task.
    inst = make_instance([("A", 8, []), ("B", 3, [])], 10)
    rows, skipped = whatif._table_rows(whatif._QuickGA(30), inst, [[["A"], ["B"]]], 110, 10, 10)
    # -20% (7.8) is shorter than task A.
    # +10% (11.1) and +20% (12.2) are longer than the 11 minutes of work, so invalid too
    assert [r.cycle_time for r in rows if r.changed == "working_time"] == [8.9]
    assert all(8 <= r.cycle_time <= 11 for r in rows)
    # production 9 (11.1) and 8 (12.5) are too long as well; 11 (9.1) and 12 (8.3) are fine
    assert skipped == {"too_short": 1, "too_long": 4} and len(rows) == 3
    assert whatif._basis(inst, 3, skipped, 0) == (
        "3 GA re-runs. 1 change skipped: it would make the cycle time shorter than the longest task (8 min). "
        "4 changes skipped: they would make the cycle time longer than the total work (11 min).")


def test_the_text_under_the_table_says_what_the_budget_cut_short():
    skipped = whatif.Counter(too_short=2, time_limit=3)
    inst = make_instance([("A", 14, []), ("B", 9, ["A"])], 16)
    assert whatif._basis(inst, 1, skipped, 1) == (
        "1 GA re-run. 2 changes skipped: they would make the cycle time shorter than the longest task (14 min). "
        "3 changes and 1 task split skipped: the time limit was reached.")


def test_working_time_never_goes_above_24_hours():
    # C = 1400 / 100 = 14; 1540 and 1680 minutes would be more than a day
    inst = make_instance([(n, 7, []) for n in "ABCD"], 14)
    rows, skipped = whatif._table_rows(whatif._QuickGA(30), inst, [], 1400, 0, 100)
    assert max(r.working_time for r in rows) == 1400
    assert skipped["over_a_day"] == 2


def test_a_poor_main_result_is_not_credited_to_a_change():
    # Four operators for work that fits two: the quick re-check finds that without any change.
    inst = make_instance([(n, 5, []) for n in "ABCD"], 10)
    recs = _recommend(inst, [["A"], ["B"], ["C"], ["D"]], 100, 10)
    assert recs["WHATIF_TABLE"].message.startswith("A quick re-check found a line with 2 operators for the current")
    assert not any(row["best"] for row in recs["WHATIF_TABLE"].data["rows"])
    assert "SPLIT_TASK" not in recs


# ---- SPLIT_TASK ----


def test_split_that_saves_an_operator():
    split = _recommend(THREE_BIG, [["A"], ["B"], ["C"]], 100, 10)["SPLIT_TASK"]
    assert split.message == "Splitting task A (6 min) into two parts would save 1 operator."


def test_split_is_not_recommended_when_it_saves_nobody():
    # Six 7-minute tasks at C = 10: 6 operators, N_min = 5. One split leaves five 7s, which need 5 operators with
    # 3 min left each, and two halves of 3.5 that do not fit there: still 6.
    inst = make_instance([(n, 7, []) for n in "ABCDEF"], 10)
    assert "SPLIT_TASK" not in _recommend(inst, [[n] for n in "ABCDEF"], 100, 10)


def test_split_instance_keeps_predecessors_and_successors():
    inst, first, second = whatif.split_instance(THREE_BIG, "B")
    assert inst.times[first] == inst.times[second] == 3
    assert inst.predecessors[first] == ("A",) and inst.predecessors[second] == (first,)
    assert inst.predecessors["C"] == (second,)
    assert inst.order == ("A", first, second, "C")


def test_split_names_never_clash():
    inst = make_instance([("A", 6, []), ("A (1)", 2, ["A"])], 10)
    split, first, second = whatif.split_instance(inst, "A")
    assert len(set(split.order)) == 3 and split.predecessors["A (1)"] == (second,)


# ---- MOVE_TASK ----


def test_move_to_the_most_idle_operator():
    # Loads 9, 5, 1. Moving B (4) gives 5, 5, 5: perfectly even. Moving A (5) gives 4, 5, 6.
    inst = make_instance([("A", 5, []), ("B", 4, []), ("C", 5, []), ("D", 1, [])], 10)
    stations = [["A", "B"], ["C"], ["D"]]
    move = whatif.move_task(inst, stations)
    assert move.message == "Move task B from W1 to W3 to even out the workload."
    assert move.station == 3
    moved = [["A"], ["C"], ["D", "B"]]
    assert check_solution(inst, moved) == []
    assert compute_metrics(10, [5, 5, 5]).smoothness_index == 0


def test_move_respects_the_u_line_rule():
    # Chain A-B-C-D at C = 12, loads 9, 8, 2. Moving A or B to W3 would even out the loads, but then B (without A)
    # or C (without B) starts with neither its predecessor nor its successor done. Moving C would empty W2.
    inst = make_instance([("A", 4, []), ("B", 5, ["A"]), ("C", 8, ["B"]), ("D", 2, ["C"])], 12)
    assert check_solution(inst, [["B"], ["C"], ["D", "A"]])
    assert check_solution(inst, [["A"], ["C"], ["D", "B"]])
    assert whatif.move_task(inst, [["A", "B"], ["C"], ["D"]]) is None


def test_no_move_when_nothing_gets_more_even():
    assert whatif.move_task(THREE_BIG, [["A"], ["B"], ["C"]]) is None


# ---- EXTRA_OPERATORS_EXPLAINED ----


def test_extra_operators_from_task_sizes():
    rec = whatif.explain_extra_operators(THREE_BIG, 3)  # N_min 2, LB 3
    assert rec.message.startswith("The extra operator is unavoidable because of task sizes")
    partly = whatif.explain_extra_operators(THREE_BIG, 4)
    assert partly.message.startswith("1 of the 2 extra operators is unavoidable because of task sizes")


def test_extra_operators_not_explained_by_task_sizes():
    inst = make_instance([(n, 4, []) for n in "ABCDE"], 10)  # N_min = LB = 2 (two per operator needs 3)
    rec = whatif.explain_extra_operators(inst, 3)
    assert rec.message.startswith("Task sizes alone do not explain the 1 extra operator above the minimum of 2")
    assert whatif.explain_extra_operators(inst, 2) is None


# ---- budget and errors ----


def test_tiny_budget_skips_the_checks_and_says_so():
    started = time.perf_counter()
    recs = _recommend(THREE_BIG, [["A"], ["B"], ["C"]], 100, 10, budget=1e-6)
    assert time.perf_counter() - started < 0.5
    assert "SPLIT_TASK" not in recs
    assert recs["WHATIF_TABLE"].message.startswith("Changes to working time and production were not checked. The time")
    assert "limited" in recs["WHATIF_TABLE"].message
    assert recs["WHATIF_TABLE"].data is None
    assert "skipped: the time limit was reached." in recs["WHATIF_TABLE"].triggered_by
    assert "EXTRA_OPERATORS_EXPLAINED" in recs  # needs no GA run


def test_budget_is_respected_on_a_large_line():
    inst = make_instance([(f"T{i}", 2 + i * 7 % 13, [f"T{i - 1}"] if i else []) for i in range(50)], 16)
    stations = [[p.name for p in s] for s in solver.engine.solve(inst, {}, seed=1).stations]
    started = time.perf_counter()
    recs = _recommend(inst, stations, 480, 30, budget=0.3)
    # the budget, plus at most one generation of the small GA (and slack for a busy machine)
    assert time.perf_counter() - started < 1.5
    assert "limited" in recs["WHATIF_TABLE"].message


def test_an_error_in_the_what_if_code_does_not_break_the_run(monkeypatch, caplog):
    def broken(*args, **kwargs):
        raise RuntimeError("boom")

    monkeypatch.setattr(solver, "what_if_recommendations", broken)
    with caplog.at_level(logging.WARNING):
        result = _solve_example("six_task_input.json", monkeypatch)
    assert result.solution.num_stations == 3
    assert [r.code for r in result.recommendations] == ["MIN_STATIONS_REACHED", "WELL_BALANCED"]
    assert "what-if recommendations failed" in caplog.text


def test_zero_budget_turns_them_off(monkeypatch):
    result = _solve_example("six_task_input.json", monkeypatch, budget=0)
    assert not WHAT_IF_CODES & {r.code for r in result.recommendations}


def test_same_input_gives_the_same_recommendations(monkeypatch):
    first = _solve_example("eight_task_input.json", monkeypatch).recommendations
    assert first == _solve_example("eight_task_input.json", monkeypatch).recommendations
