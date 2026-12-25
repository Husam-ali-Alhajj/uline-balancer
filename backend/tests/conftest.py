"""Test setup. The environment is configured BEFORE the app is imported:
a throw-away SQLite database and the inline executor (runs finish inside the request)."""

import os
import tempfile
from pathlib import Path

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["RUN_EXECUTOR"] = "inline"
os.environ["SUPABASE_URL"] = ""  # sign-in off; auth tests set it themselves
os.environ["SUPABASE_PUBLISHABLE_KEY"] = ""  # never the developer's real key from backend/.env
os.environ["AUTH_RATE_LIMIT_PER_MINUTE"] = "0"  # off; test_auth_api.py turns it on
os.environ["WHATIF_BUDGET_SECONDS"] = "0"  # off: they depend on machine speed; test_whatif.py turns them on
os.environ["RATE_LIMIT_RUNS_PER_MINUTE"] = "0"  # off; test_rate_limit.py turns it on

import pytest  # noqa: E402

BACKEND = Path(__file__).resolve().parents[1]
CONTRACTS = BACKEND.parent / "contracts"


@pytest.fixture(scope="session")
def client():
    from alembic.config import Config
    from fastapi.testclient import TestClient

    from alembic import command

    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "alembic"))
    command.upgrade(cfg, "head")  # also tests that the migration works

    from app.main import app

    with TestClient(app) as test_client:
        yield test_client
