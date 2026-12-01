"""SUPABASE_URL is normalised at start-up, and a value with a path stops the server from starting."""

import os
import subprocess
import sys
from pathlib import Path

import pytest

from app.config import supabase_url

BACKEND = Path(__file__).resolve().parents[1]
WITH_PATH = "https://example-ref.supabase.co/rest/v1/"


def test_trailing_slash_is_stripped():
    assert supabase_url(" https://example-ref.supabase.co/ ") == "https://example-ref.supabase.co"
    assert supabase_url("https://example-ref.supabase.co") == "https://example-ref.supabase.co"
    assert supabase_url("") == ""


@pytest.mark.parametrize("value", [WITH_PATH, "https://example-ref.supabase.co/auth/v1", "https://example-ref.supabase.co?x=1"])
def test_anything_after_the_host_is_rejected_without_the_value(value):
    with pytest.raises(RuntimeError) as exc:
        supabase_url(value)
    assert "SUPABASE_URL" in str(exc.value)
    assert "example-ref" not in str(exc.value)


def test_server_refuses_to_start_with_a_path():
    env = os.environ | {"SUPABASE_URL": WITH_PATH, "DATABASE_URL": "sqlite://", "RUN_EXECUTOR": "inline"}
    proc = subprocess.run([sys.executable, "-c", "import app.main"], cwd=BACKEND, env=env,
                          capture_output=True, text=True, timeout=60)
    assert proc.returncode != 0
    assert "SUPABASE_URL must be only the project address" in proc.stderr
    assert "example-ref" not in proc.stderr
