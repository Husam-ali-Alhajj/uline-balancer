"""POST /validate and POST /runs report every problem at once, each with its field path (task A.5.5).

Both endpoints validate with ProblemInput, so they must give the same details. Paths use dots: tasks.2.time.
"""

import pytest

FIVE_PROBLEMS = {
    "tasks": [
        {"name": "A", "time": 2},
        {"name": "A", "time": 1},  # duplicate name
        {"name": "B", "time": -1},  # time <= 0
        {"name": "C", "time": 1, "predecessors": ["Z"]},  # unknown predecessor
        {"name": "D", "time": 1, "predecessors": ["E"]},  # cycle D <-> E
        {"name": "E", "time": 1, "predecessors": ["D"]},
    ],
    "working_time_per_day": 8,
    "break_time_per_day": 8,  # break >= working time
    "production_per_day": 1,
}

FIVE_EXPECTED = {
    "tasks.1.name": "duplicate task names: A",
    "tasks.2.time": "Input should be greater than 0",
    "tasks.3.predecessors.0": "task 'C' has unknown predecessor 'Z'",
    "tasks": "precedence graph contains a cycle involving: D, E",
    "break_time_per_day": "break and down time must be smaller than the working time per day",
}


def _details(response) -> dict[str, str]:
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    fields = [d["field"] for d in error["details"]]
    assert len(fields) == len(set(fields)), fields
    return {d["field"]: d["message"] for d in error["details"]}


@pytest.mark.parametrize("path", ["/validate", "/runs"])
def test_five_problems_all_reported_with_paths(client, path):
    assert _details(client.post(path, json=FIVE_PROBLEMS)) == FIVE_EXPECTED


def test_validate_and_runs_give_identical_details(client):
    validate = client.post("/validate", json=FIVE_PROBLEMS).json()
    runs = client.post("/runs", json=FIVE_PROBLEMS).json()
    assert validate == runs


@pytest.mark.parametrize("path", ["/validate", "/runs"])
def test_cross_field_error_still_reported_with_a_field_error(client, path):
    body = {
        "tasks": [{"name": "A", "time": 2}, {"name": "B", "time": 3, "predecessors": ["Q"]}],
        "working_time_per_day": 8,
        "production_per_day": 2,  # C = 4 <= total work 5
        "ga_settings": {"tournament_size": 99},  # field error
    }
    assert _details(client.post(path, json=body)) == {
        "ga_settings.tournament_size": "Input should be less than or equal to 20",
        "tasks.1.predecessors.0": "task 'B' has unknown predecessor 'Q'",
    }


CROSS_FIELD_PATHS = {
    "own predecessor": (
        {"tasks": [{"name": "A", "time": 2, "predecessors": ["A"]}], "working_time_per_day": 2,
         "production_per_day": 1},
        {"tasks.0.predecessors.0": "task 'A' cannot be its own predecessor"}),
    "task longer than the cycle time": (
        {"tasks": [{"name": "A", "time": 2}, {"name": "B", "time": 9}], "working_time_per_day": 480,
         "production_per_day": 60},
        {"tasks.1.time": "task 'B' (9 min) is longer than the cycle time (8 min)"}),
    "cycle time longer than the total work": (
        {"tasks": [{"name": "A", "time": 2}], "working_time_per_day": 480, "production_per_day": 10},
        {"production_per_day": "the cycle time (48 min) is longer than the total work content (2 min); "
                               "increase the production per day"}),
}


@pytest.mark.parametrize("case", CROSS_FIELD_PATHS)
def test_cross_field_paths(client, case):
    body, expected = CROSS_FIELD_PATHS[case]
    assert _details(client.post("/validate", json=body)) == expected
