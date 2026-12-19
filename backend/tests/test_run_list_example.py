"""contracts/examples/run_list.json (GET /runs) must parse as the backend's RunSummary list.
There is no JSON Schema for the list, so the Pydantic model is the check."""

from helpers import load_example
from pydantic import TypeAdapter

from app.schemas.run import RunSummary


def test_run_list_example_matches_run_summary():
    data = load_example("run_list.json")
    runs = TypeAdapter(list[RunSummary]).validate_python(data)
    assert len(runs) == len(data) > 0
    # Contract rule (contracts/README.md): num_stations and efficiency are null unless the run succeeded.
    for run in runs:
        if run.status != "succeeded":
            assert run.num_stations is None and run.efficiency is None
