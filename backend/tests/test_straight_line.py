"""Straight-line mode (comparison scripts only; the API always balances a U-line): every task after all its
predecessors, so no 'back' placement ever, and every solution passes the straight-line check."""

import random

from helpers import instance_from_input, load_example, random_instance

from app.ga import engine
from app.ga.decoder import decode
from app.ga.exact import solve_exact
from app.ga.placement import check_solution, place_station

FAST = {"population_size": 20, "max_generations": 20, "stagnation_limit": 10}


def test_ga_straight_solutions_are_front_only_and_pass_the_straight_check():
    rng = random.Random(11)
    for i in range(40):
        inst = random_instance(rng, rng.randint(2, 15), rng.choice([0.1, 0.3, 0.6]), 20)
        outcome = engine.solve(inst, FAST, seed=i, straight=True)
        assert all(p.side == "front" for station in outcome.stations for p in station)
        names = [[p.name for p in station] for station in outcome.stations]
        assert check_solution(inst, names, straight=True) == []
        assert check_solution(inst, names) == []  # a straight line is also a valid U-line


def test_decoded_random_permutations_pass_the_straight_check():
    rng = random.Random(12)
    for _ in range(200):
        inst = random_instance(rng, rng.randint(2, 12), rng.choice([0.1, 0.3, 0.6]), 20)
        stations = decode(inst, rng.sample(list(inst.order), len(inst.order)), straight=True)
        assert check_solution(inst, stations, straight=True) == []


def test_the_straight_check_rejects_a_back_placement():
    inst = instance_from_input(load_example("eight_task_input.json"))
    u_line = [[p.name for p in s] for s in engine.solve(inst, {}, seed=42).stations]
    assert check_solution(inst, u_line) == []
    problems = check_solution(inst, u_line, straight=True)
    assert problems and all("straight-line precedence rule" in p for p in problems)
    assert place_station(inst, ["A", "D"], set(), straight=True) is None  # D needs C first on a straight line


def test_u_line_never_needs_more_stations_than_straight():
    rng = random.Random(13)
    for _ in range(60):
        inst = random_instance(rng, rng.randint(2, 9), rng.choice([0.1, 0.3, 0.6]), 20)
        straight, u_line = solve_exact(inst, straight=True), solve_exact(inst)
        assert straight.status == u_line.status == "optimal"
        assert u_line.num_stations <= straight.num_stations
        assert check_solution(inst, straight.stations, straight=True) == []


def test_ie_eight_task_example_needs_5_straight_and_4_u_line():
    inst = instance_from_input(load_example("eight_task_input.json"))
    assert solve_exact(inst, straight=True).num_stations == 5
    assert solve_exact(inst).num_stations == 4
    assert len(engine.solve(inst, {}, seed=42, straight=True).stations) == 5
    assert len(engine.solve(inst, {}, seed=42).stations) == 4
