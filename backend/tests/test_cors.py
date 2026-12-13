"""CORS: only the frontend origin from ALLOWED_ORIGINS may call the API from a browser, including with the
sign-in token (Authorization header) and the POST and DELETE methods. No wildcard anywhere."""

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest
from starlette.middleware.cors import CORSMiddleware

from app import config

BACKEND = Path(__file__).resolve().parents[1]
OTHER_ORIGIN = "http://evil.example"


def _preflight(client, origin: str, method: str):  # noqa: ANN001, ANN202
    return client.options("/runs", headers={
        "Origin": origin,
        "Access-Control-Request-Method": method,
        "Access-Control-Request-Headers": "authorization, content-type",
    })


@pytest.mark.parametrize("method", ["POST", "DELETE"])
def test_preflight_from_the_allowed_origin_is_allowed(client, method):
    origin = config.ALLOWED_ORIGINS[0]
    response = _preflight(client, origin, method)
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == origin
    assert method in response.headers["access-control-allow-methods"]
    assert "authorization" in response.headers["access-control-allow-headers"].lower()


@pytest.mark.parametrize("method", ["POST", "DELETE"])
def test_preflight_from_another_origin_is_refused(client, method):
    response = _preflight(client, OTHER_ORIGIN, method)
    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers


def test_simple_request_from_another_origin_gets_no_cors_header(client):
    response = client.get("/health", headers={"Origin": OTHER_ORIGIN})
    assert "access-control-allow-origin" not in response.headers


def test_origins_come_only_from_allowed_origins_with_no_wildcard():
    from app.main import app

    cors = [m for m in app.user_middleware if m.cls is CORSMiddleware]
    assert len(cors) == 1
    options = cors[0].kwargs
    assert options["allow_origins"] is config.ALLOWED_ORIGINS
    assert "allow_origin_regex" not in options and not options.get("allow_credentials")
    assert "*" not in options["allow_methods"] and "*" not in options["allow_headers"]
    assert not any("*" in origin for origin in config.ALLOWED_ORIGINS)


def test_allowed_origins_is_read_from_the_environment():
    code = "import json; from app import config; print(json.dumps(config.ALLOWED_ORIGINS))"
    env = os.environ | {"ALLOWED_ORIGINS": " https://a.example , https://b.example ,", "SUPABASE_URL": ""}
    out = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True, check=True)
    assert json.loads(out.stdout) == ["https://a.example", "https://b.example"]
