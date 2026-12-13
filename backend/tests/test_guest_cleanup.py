"""Guest-run cleanup (run_service.delete_old_guest_runs, app/scripts/cleanup.py)."""

import os
import subprocess
import sys
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import select

from app.db.models import Run
from app.db.session import SessionLocal
from app.scripts import cleanup
from app.services.run_service import delete_old_guest_runs

NOW = datetime(2026, 12, 2, 12, 0, tzinfo=UTC)
OWNER = uuid.uuid4()
BACKEND = Path(__file__).resolve().parents[1]


def _add(status: str, days_ago: float | None, owner: uuid.UUID | None = None, created_days_ago: float = 30) -> uuid.UUID:
    run = Run(id=uuid.uuid4(), status=status, owner_id=owner, input={"tasks": []},
              created_at=NOW - timedelta(days=created_days_ago),
              finished_at=None if days_ago is None else NOW - timedelta(days=days_ago))
    with SessionLocal() as session:
        session.add(run)
        session.commit()
    return run.id


def _ids() -> set[uuid.UUID]:
    with SessionLocal() as session:
        return set(session.scalars(select(Run.id)))


def test_old_guest_runs_go_and_everything_else_stays(client):  # noqa: ARG001  (client creates the tables)
    old = {_add("succeeded", 8), _add("failed", 30), _add("failed", None, created_days_ago=9)}
    kept = {
        _add("succeeded", 6),                       # recent guest run
        _add("succeeded", 6.99),                    # just inside the 7 days
        _add("succeeded", 100, owner=OWNER),        # owned: never deleted
        _add("failed", 100, owner=OWNER),
        _add("running", None, created_days_ago=50),  # active: never deleted, however old
        _add("queued", None, created_days_ago=50),
    }
    assert delete_old_guest_runs(7, now=NOW) == len(old)
    remaining = _ids()
    assert not old & remaining
    assert kept <= remaining
    assert delete_old_guest_runs(7, now=NOW) == 0  # nothing left to delete
    assert delete_old_guest_runs(0, now=NOW + timedelta(days=1000)) == 0  # 0 = off
    with SessionLocal() as session:  # leave the shared test database as it was
        for run_id in kept:
            session.delete(session.get(Run, run_id))
        session.commit()


def test_cli_deletes_with_the_given_retention(client, capsys):  # noqa: ARG001
    old = _add("succeeded", 400 * 365)  # finished long before today
    assert cleanup.main(["--days", "7"]) >= 1
    assert old not in _ids()
    assert "Deleted" in capsys.readouterr().out


def test_cli_says_cleanup_is_off_at_zero(client, capsys):  # noqa: ARG001
    old = _add("succeeded", 400 * 365)
    assert cleanup.main(["--days", "0"]) == 0
    out = capsys.readouterr().out
    assert "guest cleanup is off" in out and "more than 0 days" not in out
    assert old in _ids()  # nothing deleted
    with SessionLocal() as session:
        session.delete(session.get(Run, old))
        session.commit()


def test_cli_runs_as_a_module(tmp_path):
    env = os.environ | {"DATABASE_URL": f"sqlite:///{tmp_path}/cli.db", "SUPABASE_URL": ""}
    code = ("import sys; from app.db.models import Base; from app.db.session import engine; "
            "Base.metadata.create_all(engine); "
            "from app.scripts import cleanup; sys.exit(0 if cleanup.main(['--days', '7']) == 0 else 1)")
    out = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True, timeout=60)
    assert out.returncode == 0, out.stderr
    assert "Deleted 0 guest runs" in out.stdout
    help_out = subprocess.run([sys.executable, "-m", "app.scripts.cleanup", "--help"], cwd=BACKEND, env=env,
                              capture_output=True, text=True, timeout=60)
    assert help_out.returncode == 0 and "--days" in help_out.stdout
