"""Calls to Supabase Auth on the user's behalf, so the frontend only ever talks to our API (docs/FRONTEND_AUTH.md).

Uses the publishable key only. Passwords, tokens and Supabase's error bodies are never logged or passed on:
callers get a fixed ApiError, and Supabase's answer is reduced to the fields the API returns.
"""

from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request
from typing import Any

from app import config
from app.api.errors import ApiError

TIMEOUT_S = 5

logger = logging.getLogger(__name__)


def _disabled() -> ApiError:
    return ApiError(503, "sign_in_disabled", "Sign-in is not available on this server.")


def _unavailable() -> ApiError:
    return ApiError(503, "auth_unavailable", "Sign-in cannot be checked right now. Try again shortly.")


def _rate_limited() -> ApiError:
    return ApiError(429, "rate_limited", "Too many sign-in attempts. Try again in a minute.")


def _post(path: str, body: dict[str, Any] | None, token: str | None = None) -> tuple[int, dict[str, Any]]:
    """POST to {SUPABASE_URL}/auth/v1{path}. Returns (status, JSON body or {}); a network failure is status 0."""
    headers = {"apikey": config.SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body if body is not None else {}).encode("utf-8")
    request = urllib.request.Request(f"{config.SUPABASE_URL}/auth/v1{path}", data=data, headers=headers,
                                     method="POST")
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
            status, raw = response.status, response.read()
    except urllib.error.HTTPError as err:
        status, raw = err.code, err.read()
    except (urllib.error.URLError, TimeoutError, OSError):
        logger.warning("Supabase Auth not reachable (%s)", path.split("?")[0])  # no URL query, no body
        return 0, {}
    try:
        parsed = json.loads(raw) if raw else {}
    except ValueError:
        parsed = {}
    return status, parsed if isinstance(parsed, dict) else {}


def _session(body: dict[str, Any]) -> dict[str, Any]:
    """Only the fields the API returns. A 200 without them counts as Supabase not working."""
    user = body.get("user")
    try:
        session = {
            "access_token": str(body["access_token"]),
            "refresh_token": str(body["refresh_token"]),
            "expires_in": int(body["expires_in"]),
            "user": {"id": str(user["id"]), "email": user.get("email")},
        }
    except (KeyError, TypeError, ValueError):
        raise _unavailable() from None
    return session


def sign_in(email: str, password: str) -> dict[str, Any]:
    if not config.SIGN_IN_ENABLED:
        raise _disabled()
    status, body = _post("/token?grant_type=password", {"email": email, "password": password})
    if status == 200:
        return _session(body)
    if status == 429:
        raise _rate_limited()
    if status in (400, 401, 403, 422):
        raise ApiError(401, "invalid_credentials", "Wrong email or password.")
    raise _unavailable()  # network failure or 5xx


def refresh(refresh_token: str) -> dict[str, Any]:
    if not config.SIGN_IN_ENABLED:
        raise _disabled()
    status, body = _post("/token?grant_type=refresh_token", {"refresh_token": refresh_token})
    if status == 200:
        return _session(body)
    if status == 429:
        raise _rate_limited()
    if status in (400, 401, 403, 404, 422):
        raise ApiError(401, "invalid_token", "The sign-in has ended. Please sign in again.")
    raise _unavailable()


def sign_out(access_token: str | None) -> None:
    """Ends this session at Supabase. Best effort: the frontend forgets the tokens whatever happens here."""
    if not config.SIGN_IN_ENABLED or not access_token:
        return
    _post("/logout?scope=local", None, token=access_token)
