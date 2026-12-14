"""Algorithm test suite on random instances (AI engineer): every GA and baseline solution on many generated
instances passes the independent checker, never uses fewer than N_min stations, the GA is never worse than the
baseline, and the same seed gives the same result."""

import math

import pytest

from app.ga import engine
from app.ga.baseline import solve_baseline
from app.ga.placement import check_solution
from ml_training.generator import SHAPES, generate

QUICK = {"population_size": 20, "max_generations": 30, "stagnation_limit": 10}


def _n_min(inst):
    return max(1, math.ceil(sum(inst.times.values()) / inst.cycle_time - 1e-9))


def _check(inst, settings, seed):
    outcome = engine.solve(inst, settings, seed=seed)
    stations = [[p.name for p in station] for station in outcome.stations]
    assert check_solution(inst, stations) == []
    baseline = solve_baseline(inst)
    assert check_solution(inst, baseline) == []
    assert len(stations) >= _n_min(inst)
    assert len(stations) <= len(baseline)  # by construction (docs/DECISIONS.md, "D8 Baseline")
    assert sorted(n for s in stations for n in s) == sorted(inst.order)  # every task exactly once
    for station in outcome.stations:  # side labels come from the shared placement rule
        assert all(p.side in ("front", "back") for p in station)
    return outcome


@pytest.mark.parametrize("index", range(120))
def test_random_instance_solutions_are_feasible(index):
    _check(generate(index, "test-ga").instance, QUICK, seed=index)


@pytest.mark.parametrize("shape", SHAPES)
def test_fifty_task_instances_with_default_settings(shape):
    _check(generate(0, "test-ga-50", shape=shape, n_tasks=50).instance, {}, seed=1)


@pytest.mark.parametrize("index", range(5))
def test_same_seed_same_result_on_random_instances(index):
    inst = generate(index, "test-ga-seed").instance
    first = engine.solve(inst, QUICK, seed=11)
    second = engine.solve(inst, QUICK, seed=11)
    assert first.stations == second.stations
    assert first.best_fitness == second.best_fitness


@pytest.mark.slow
@pytest.mark.parametrize("index", range(400))
def test_many_random_instances_are_feasible(index):
    _check(generate(index, "test-ga-slow").instance, QUICK, seed=index)
