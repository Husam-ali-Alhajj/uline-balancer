"""The quality scripts' lower bound LB (scripts/ga_quality.py): never above the exact optimum, never below N_min."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from ga_quality import SHAPES, lower_bound, make_instance, n_min  # noqa: E402

from app.ga.exact import solve_exact  # noqa: E402
from app.ga.types import Instance  # noqa: E402

SIZES = (6, 7, 8, 9, 10)
PER_SHAPE_AND_SIZE = 20  # 3 shapes x 5 sizes x 20 = 300 instances


def test_lb_between_n_min_and_the_exact_optimum_on_300_instances():
    above_n_min = 0
    for shape in SHAPES:
        for n in SIZES:
            for i in range(PER_SHAPE_AND_SIZE):
                inst = make_instance(shape, n, i, "LB")  # task times 1..20, C = 20: halves (t = 10) do occur
                exact = solve_exact(inst)
                assert exact.status == "optimal"
                lb = lower_bound(inst)
                assert n_min(inst) <= lb <= exact.num_stations, f"{shape}-{n}-{i}"
                above_n_min += lb > n_min(inst)
    assert above_n_min > 0  # the n_big / n_half term is actually exercised


def _inst(times: list[float], cycle: float) -> Instance:
    names = [f"T{i}" for i in range(len(times))]
    return Instance(times=dict(zip(names, times, strict=True)), predecessors={x: () for x in names},
                    cycle_time=cycle, order=tuple(names))


def test_big_and_half_tasks():
    assert lower_bound(_inst([6, 6, 6], 10)) == 3  # three big tasks: N_min is only 2
    assert lower_bound(_inst([5, 5, 5], 10)) == 2  # three halves: two per station
    assert lower_bound(_inst([6, 5, 5], 10)) == 2  # a half never joins a big task; two halves together
    assert lower_bound(_inst([6, 6, 5], 10)) == 3
    assert lower_bound(_inst([1, 2, 3], 10)) == 1  # no big or half task: LB = N_min
