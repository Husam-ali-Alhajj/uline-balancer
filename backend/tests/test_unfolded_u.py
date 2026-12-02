"""The IE section 6 model in CP-SAT agrees with exact.py (task A.4.4, research only).

Skipped when the research dependencies (requirements-research.txt) are not installed, as in CI.
The full 288-instance comparison: python -m research.compare_exact (docs/results/unfolded_u_agreement.md).
"""

import pytest

pytest.importorskip("ortools")

from helpers import instance_from_input, load_example, make_instance

from app.ga.placement import check_solution
from research import compare_exact
from research.unfolded_u import solve_unfolded


@pytest.mark.parametrize(("example", "stations"), [("six_task_input.json", 3), ("eight_task_input.json", 4)])
def test_contract_examples_reach_the_known_optimum(example, stations):
    inst = instance_from_input(load_example(example))
    result = solve_unfolded(inst)
    assert (result.status, result.num_stations) == ("optimal", stations)
    assert check_solution(inst, result.stations) == []


def test_fixed_assignment_that_breaks_the_u_rule_is_infeasible():
    # chain A -> B -> C; B alone in station 1 has neither its predecessor nor its successor done
    inst = make_instance([("A", 6, []), ("B", 6, ["A"]), ("C", 6, ["B"])], cycle=10)
    assert check_solution(inst, [["B"], ["A"], ["C"]]) != []
    assert solve_unfolded(inst, fixed=[["B"], ["A"], ["C"]]).status == "infeasible"


@pytest.mark.slow
def test_model_agrees_with_exact_on_30_instances():
    failures = []
    for shape in compare_exact.SHAPES:  # 6 shapes x sizes 6..10 = 30 instances
        for n in range(6, 11):
            row = compare_exact.compare(compare_exact.make_instance(shape, n, 0))
            if not row["ok"]:
                failures.append((shape, n, row))
    assert failures == []
