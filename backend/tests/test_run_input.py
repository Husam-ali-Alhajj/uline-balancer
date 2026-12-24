"""GET /runs/{id} returns the saved input of a run, for every status, as it was saved: it is not re-checked against
today's limits, so a run saved under older rules still opens."""

import json
import uuid
from datetime import UTC, datetime

import pytest
from helpers import CONTRACTS, load_example
from jsonschema import Draft202012Validator

from app.db.models import Run
from app.db.session import SessionLocal

STATUS_SCHEMA = json.loads((CONTRACTS / "run_status.schema.json").read_text(encoding="utf-8"))


def _store(saved_input: dict, status: str = "succeeded") -> str:
    run = Run(
        id=uuid.uuid4(),
        title="saved earlier",
        status=status,
        input=saved_input,
        result=load_example("six_task_result.json") if status == "succeeded" else None,
        error={"code": "internal_error", "message": "It failed."} if status == "failed" else None,
        created_at=datetime.now(UTC),
        finished_at=datetime.now(UTC) if status in ("succeeded", "failed") else None,
    )
    with SessionLocal() as session:
        session.add(run)
        session.commit()
    return str(run.id)


def test_a_new_run_returns_its_full_input(client):
    body = load_example("six_task_input.json")
    created = client.post("/runs", json=body)
    status = client.get(f"/runs/{created.json()['run_id']}").json()
    assert status["input"] == load_example("six_task_run_status_succeeded.json")["input"]
    assert {t["name"]: t["predecessors"] for t in status["input"]["tasks"]}["D"] == ["B", "C"]
    Draft202012Validator(STATUS_SCHEMA).validate(status)


@pytest.mark.parametrize("status", ["queued", "running", "succeeded", "failed"])
def test_every_status_returns_the_input(client, status):
    saved = load_example("eight_task_input.json")
    run_id = _store(saved, status)
    try:
        response = client.get(f"/runs/{run_id}")
        assert response.status_code == 200
        assert response.json()["input"] == saved
        Draft202012Validator(STATUS_SCHEMA).validate(response.json())
    finally:
        with SessionLocal() as session:  # a queued or running row would count as an active run in later tests
            session.delete(session.get(Run, uuid.UUID(run_id)))
            session.commit()


def test_an_old_input_that_breaks_todays_rules_still_opens(client):
    saved = {
        "tasks": [{"name": f"T{i}", "time": 1.0} for i in range(60)],  # today at most 50 tasks
        "working_time_per_day": 480.0,  # and no break_time_per_day, as before that field existed
        "production_per_day": 1,  # cycle time above the total work: refused today
        "ga_settings": {"tournament_size": 99, "old_setting": 1},
    }
    assert client.post("/validate", json=saved).status_code == 422
    response = client.get(f"/runs/{_store(saved)}")
    assert response.status_code == 200
    assert response.json()["input"] == saved


def test_the_run_list_does_not_carry_the_input():
    from app.schemas.run import RunSummary

    assert "input" not in RunSummary.model_fields
