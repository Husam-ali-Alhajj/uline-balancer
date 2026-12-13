"""Baseline heuristic (task A.5.1, decision D8): the greedy start alone, decoded."""

import random
import sys
from pathlib import Path

import pytest
from helpers import instance_from_input, load_example, random_instance

from app.ga.baseline import solve_baseline
from app.ga.placement import check_solution
from app.services.instance import to_instance


def _assert_valid(inst, stations):
    assert check_solution(inst, stations) == [], (inst, stations)
    assert all(stations)
    assert sorted(t for s in stations for t in s) == sorted(inst.order)


@pytest.mark.parametrize("example", ["six_task_input.json", "eight_task_input.json"])
def test_contract_examples_are_feasible(example):
    inst = instance_from_input(load_example(example))
    _assert_valid(inst, solve_baseline(inst))


def test_200_random_instances_are_feasible():
    rng = random.Random(200)
    for _ in range(200):
        inst = random_instance(rng, rng.randint(1, 30), rng.choice([0.0, 0.1, 0.3, 0.6]), rng.randint(5, 20))
        _assert_valid(inst, solve_baseline(inst))


# docs/results/benchmark.csv, column "greedy alone"
BENCHMARK_GREEDY = [
    ("S1_n20", "tight", 9),
    ("S2_n20", "tight", 19),
    ("S3_n20", "medium", 11),
    ("S5_n20", "loose", 9),
    ("M1_n50", "tight", 45),
    ("M3_n50", "loose", 24),
]


@pytest.fixture(scope="module")
def benchmark_rows():
    # Research only: skipped without requirements-research.txt, as in tests/test_benchmark_workbook.py
    pytest.importorskip("openpyxl")
    pytest.importorskip("ortools")
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
    import benchmark

    params, tasks, _ = benchmark.read_workbook(benchmark.WORKBOOK)
    return {(r["name"], r["level"]): r["problem"] for r in benchmark.check_parameters(params, tasks)}


@pytest.mark.parametrize(("name", "level", "stations"), BENCHMARK_GREEDY)
def test_matches_greedy_alone_column(benchmark_rows, name, level, stations):
    inst = to_instance(benchmark_rows[(name, level)])
    result = solve_baseline(inst)
    _assert_valid(inst, result)
    assert len(result) == stations
