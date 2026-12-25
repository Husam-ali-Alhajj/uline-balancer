"""The bodies the frontend sends when a recommendation is run with one click must pass POST /validate.

frontend/tests/recommendationRun.test.js checks that the frontend's builders make exactly these files."""

import json

import pytest
from helpers import CONTRACTS

FIXTURES = CONTRACTS.parent / "frontend" / "tests" / "fixtures"


@pytest.mark.parametrize(
    ("name", "tasks", "cycle_time"),
    [("split_c", 7, 8), ("split_taken_name", 4, 8), ("working_time_528", 6, 8.8), ("production_54", 6, 8.8889),
     ("stronger_ga", 6, 8)],
)
def test_one_click_bodies_pass_validate(client, name, tasks, cycle_time):
    body = json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))
    response = client.post("/validate", json=body)
    assert response.status_code == 200, response.json()
    assert response.json()["valid"] is True
    assert response.json()["instance"]["task_count"] == tasks
    assert response.json()["instance"]["cycle_time"] == cycle_time
