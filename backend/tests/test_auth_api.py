"""Sign-in endpoints (/auth/*): Supabase Auth is never called; urllib is replaced by a fake in every test."""

import io
import json
import logging
import os
import subprocess
import sys
import urllib.error
from pathlib import Path

import jwt
import pytest

from app import config, main
from app.config import supabase_publishable_key
from app.services import supabase_auth
from app.services.rate_limit import SlidingWindowLimiter

BACKEND = Path(__file__).resolve().parents[1]
TEST_URL = "https://example-ref.supabase.co"
TEST_KEY = "sb_publishable_test-key"
PASSWORD = "Correct-Horse-9"
ACCESS = "access.token.value-123"
REFRESH = "refresh-token-value-456"

SUPABASE_SESSION = {  # what Supabase returns, with more than the API may pass on
    "access_token": ACCESS,
    "token_type": "bearer",
    "expires_in": 3600,
    "expires_at": 1999999999,
    "refresh_token": REFRESH,
    "user": {"id": "11111111-2222-3333-4444-555555555555", "email": "user@example.com",
             "phone": "", "app_metadata": {"provider": "email"}, "role": "authenticated"},
}


class FakeResponse:
    def __init__(self, status, body):
        self.status = status
        self._raw = json.dumps(body).encode()

    def read(self):
        return self._raw

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class FakeSupabase:
    """Stands in for urllib.request.urlopen and records each call."""

    def __init__(self, status=200, body=None, error=None):
        self.status, self.body, self.error = status, body if body is not None else {}, error
        self.calls = []

    def __call__(self, request, timeout=None):
        self.calls.append({"url": request.full_url, "headers": dict(request.header_items()),
                           "body": json.loads(request.data) if request.data else None, "timeout": timeout})
        if self.error is not None:
            raise self.error
        if self.status >= 400:
            raise urllib.error.HTTPError(request.full_url, self.status, "error", {},
                                         io.BytesIO(json.dumps(self.body).encode()))
        return FakeResponse(self.status, self.body)


@pytest.fixture
def sign_in_on(monkeypatch):
    monkeypatch.setattr(config, "SUPABASE_URL", TEST_URL)
    monkeypatch.setattr(config, "SUPABASE_PUBLISHABLE_KEY", TEST_KEY)
    monkeypatch.setattr(config, "SIGN_IN_ENABLED", True)


@pytest.fixture
def fake(monkeypatch):
    """Install a fake Supabase; call it with the answer to give."""
    def install(**kwargs):
        stub = FakeSupabase(**kwargs)
        monkeypatch.setattr(supabase_auth.urllib.request, "urlopen", stub)
        return stub
    return install


def sign_in(client, password=PASSWORD):
    return client.post("/auth/sign-in", json={"email": "user@example.com", "password": password})


# --- config ---------------------------------------------------------------------------------------------

def test_config_off(client, monkeypatch, fake):
    monkeypatch.setattr(config, "SIGN_IN_ENABLED", False)
    stub = fake()
    assert client.get("/auth/config").json() == {"enabled": False}
    res = sign_in(client)
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "sign_in_disabled"
    assert client.post("/auth/refresh", json={"refresh_token": REFRESH}).json()["error"]["code"] == "sign_in_disabled"
    assert stub.calls == []


def test_config_on(client, sign_in_on):
    assert client.get("/auth/config").json() == {"enabled": True}


# --- sign-in --------------------------------------------------------------------------------------------

def test_sign_in_returns_only_the_allowed_fields(client, sign_in_on, fake):
    stub = fake(body=SUPABASE_SESSION)
    res = sign_in(client)
    assert res.status_code == 200
    assert res.json() == {
        "access_token": ACCESS,
        "refresh_token": REFRESH,
        "expires_in": 3600,
        "user": {"id": "11111111-2222-3333-4444-555555555555", "email": "user@example.com"},
    }
    (call,) = stub.calls
    assert call["url"] == f"{TEST_URL}/auth/v1/token?grant_type=password"
    assert call["headers"]["Apikey"] == TEST_KEY
    assert call["headers"]["Content-type"] == "application/json"
    assert call["timeout"] == 5
    assert call["body"] == {"email": "user@example.com", "password": PASSWORD}


def test_wrong_password_is_401_without_supabase_text(client, sign_in_on, fake):
    fake(status=400, body={"code": 400, "error_code": "invalid_credentials", "msg": "Invalid login credentials"})
    res = sign_in(client, password="wrong")
    assert res.status_code == 401
    assert res.json() == {"error": {"code": "invalid_credentials", "message": "Wrong email or password.",
                                    "details": []}}


@pytest.mark.parametrize("answer", [
    {"error": urllib.error.URLError("connection refused")},
    {"error": TimeoutError("timed out")},
    {"status": 500, "body": {"msg": "internal detail"}},
    {"status": 502, "body": {}},
])
def test_supabase_down_is_503(client, sign_in_on, fake, answer):
    fake(**answer)
    res = sign_in(client)
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "auth_unavailable"
    assert "internal detail" not in res.text


def test_supabase_429_is_rate_limited(client, sign_in_on, fake):
    fake(status=429, body={"msg": "rate limit"})
    res = sign_in(client)
    assert res.status_code == 429
    assert res.json()["error"]["code"] == "rate_limited"


def test_sign_in_is_rate_limited_per_ip(client, sign_in_on, fake, monkeypatch):
    monkeypatch.setattr(main, "sign_in_limiter", SlidingWindowLimiter(2))
    stub = fake(status=400, body={"error_code": "invalid_credentials"})
    assert [sign_in(client, "x").status_code for _ in range(2)] == [401, 401]
    refused = sign_in(client, "x")
    assert refused.status_code == 429
    assert refused.json()["error"]["code"] == "rate_limited"
    assert int(refused.headers["Retry-After"]) >= 1
    assert len(stub.calls) == 2  # the refused attempt never reached Supabase


def test_invalid_body_is_422_without_the_password(client, sign_in_on, fake):
    stub = fake(body=SUPABASE_SESSION)
    long_password = "p" * 129
    res = client.post("/auth/sign-in", json={"email": "user@example.com", "password": long_password})
    assert res.status_code == 422
    assert res.json()["error"]["details"][0]["field"] == "password"
    assert long_password not in res.text
    assert client.post("/auth/sign-in", json={"email": "no-at-sign", "password": "x"}).status_code == 422
    assert stub.calls == []


# --- refresh --------------------------------------------------------------------------------------------

def test_refresh_ok(client, sign_in_on, fake):
    stub = fake(body=SUPABASE_SESSION)
    res = client.post("/auth/refresh", json={"refresh_token": REFRESH})
    assert res.status_code == 200
    assert set(res.json()) == {"access_token", "refresh_token", "expires_in", "user"}
    assert stub.calls[0]["url"] == f"{TEST_URL}/auth/v1/token?grant_type=refresh_token"
    assert stub.calls[0]["body"] == {"refresh_token": REFRESH}


def test_refresh_rejected_is_invalid_token(client, sign_in_on, fake):
    fake(status=400, body={"error_code": "refresh_token_not_found", "msg": "Invalid Refresh Token"})
    res = client.post("/auth/refresh", json={"refresh_token": "used-up"})
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "invalid_token"
    assert "Invalid Refresh Token" not in res.text


# --- sign-out -------------------------------------------------------------------------------------------

def test_sign_out_calls_logout_and_is_204(client, sign_in_on, fake):
    stub = fake(status=204, body={})
    res = client.post("/auth/sign-out", headers={"Authorization": f"Bearer {ACCESS}"})
    assert res.status_code == 204
    assert res.content == b""
    (call,) = stub.calls
    assert call["url"] == f"{TEST_URL}/auth/v1/logout?scope=local"
    assert call["headers"]["Authorization"] == f"Bearer {ACCESS}"
    assert call["headers"]["Apikey"] == TEST_KEY


@pytest.mark.parametrize("answer", [{"status": 401, "body": {"msg": "bad jwt"}},
                                    {"error": urllib.error.URLError("down")}])
def test_sign_out_ignores_supabase_errors(client, sign_in_on, fake, answer):
    fake(**answer)
    assert client.post("/auth/sign-out", headers={"Authorization": "Bearer whatever"}).status_code == 204


def test_sign_out_without_a_token_is_204_and_calls_nothing(client, sign_in_on, fake):
    stub = fake()
    assert client.post("/auth/sign-out").status_code == 204
    assert stub.calls == []


# --- start-up refuses a secret key ----------------------------------------------------------------------

def test_publishable_and_anon_keys_are_accepted():
    assert supabase_publishable_key(" sb_publishable_abc ") == "sb_publishable_abc"
    anon = jwt.encode({"role": "anon", "iss": "supabase"}, "not-a-real-secret-but-long-enough-for-hs256", algorithm="HS256")
    assert supabase_publishable_key(anon) == anon
    assert supabase_publishable_key("") == ""


@pytest.mark.parametrize("value", [
    "sb_secret_abcdef123456",
    jwt.encode({"role": "service_role", "iss": "supabase"}, "not-a-real-secret-but-long-enough-for-hs256",
               algorithm="HS256"),
])
def test_secret_keys_are_rejected_without_the_value(value):
    with pytest.raises(RuntimeError) as exc:
        supabase_publishable_key(value)
    assert "secret key" in str(exc.value)
    assert value not in str(exc.value)


def test_server_refuses_to_start_with_a_secret_key():
    secret = "sb_secret_abcdef123456"
    env = os.environ | {"SUPABASE_PUBLISHABLE_KEY": secret, "DATABASE_URL": "sqlite://", "RUN_EXECUTOR": "inline"}
    proc = subprocess.run([sys.executable, "-c", "import app.main"], cwd=BACKEND, env=env,
                          capture_output=True, text=True, timeout=60)
    assert proc.returncode != 0
    assert "SUPABASE_PUBLISHABLE_KEY is a secret key" in proc.stderr
    assert secret not in proc.stderr


# --- nothing secret in the logs -------------------------------------------------------------------------

def test_no_password_or_token_in_the_logs(client, sign_in_on, fake, caplog):
    caplog.set_level(logging.DEBUG)
    fake(body=SUPABASE_SESSION)
    sign_in(client)
    client.post("/auth/refresh", json={"refresh_token": REFRESH})
    client.post("/auth/sign-out", headers={"Authorization": f"Bearer {ACCESS}"})
    fake(status=400, body={"error_code": "invalid_credentials", "msg": "Invalid login credentials"})
    sign_in(client)
    fake(error=urllib.error.URLError("down"))
    sign_in(client)
    client.post("/auth/refresh", json={"refresh_token": REFRESH})
    assert caplog.records, "the fake Supabase-down call should have logged a warning"
    for secret in (PASSWORD, ACCESS, REFRESH, TEST_KEY, "Invalid login credentials"):
        assert secret not in caplog.text
