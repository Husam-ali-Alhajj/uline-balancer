"""The instance generator (ml_training/generator.py) makes valid, varied and repeatable instances."""

import pytest

from app.schemas.problem import ProblemInput
from ml_training.generator import MAX_TASKS, MIN_TASKS, SHAPES, TIME_PROFILES, generate


@pytest.mark.parametrize("index", range(150))
def test_generated_instance_passes_the_app_validation(index):
    gen = generate(index, "test-generator")
    problem = ProblemInput.model_validate(gen.to_problem_input())
    assert problem.cycle_time == pytest.approx(gen.instance.cycle_time)
    assert MIN_TASKS <= gen.n_tasks <= MAX_TASKS
    assert max(gen.instance.times.values()) <= gen.instance.cycle_time + 1e-9


@pytest.mark.parametrize("shape", SHAPES)
@pytest.mark.parametrize("profile", TIME_PROFILES)
@pytest.mark.parametrize("n", [MIN_TASKS, 6, 13, MAX_TASKS])
def test_every_shape_profile_and_size_is_valid(shape, profile, n):
    gen = generate(0, "test-generator", shape=shape, n_tasks=n, time_profile=profile)
    ProblemInput.model_validate(gen.to_problem_input())
    assert gen.n_tasks == n and gen.shape == shape and gen.time_profile == profile


def test_same_seed_gives_same_instance_and_different_seeds_differ():
    assert generate(7, "a") == generate(7, "a")
    assert generate(7, "a").instance != generate(7, "b").instance


def test_chain_shape_is_a_chain():
    preds = generate(3, "test-generator", shape="chain", n_tasks=10).instance.predecessors
    assert preds["T1"] == ()
    assert all(preds[f"T{i}"] == (f"T{i - 1}",) for i in range(2, 11))


def test_task_count_outside_the_app_limits_is_refused():
    with pytest.raises(ValueError):
        generate(0, n_tasks=MAX_TASKS + 1)
