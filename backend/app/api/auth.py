"""Sign-in endpoints: the frontend signs in through our API and never calls Supabase (docs/FRONTEND_AUTH.md).

Thin: the Supabase calls are in app/services/supabase_auth.py. Checking a token on other requests stays in
app/auth.py. POST /auth/sign-in is rate-limited per client IP in app/main.py.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Header, Response
from pydantic import BaseModel, ConfigDict, Field

from app import config
from app.services import supabase_auth

router = APIRouter(prefix="/auth", tags=["auth"])


class SignInRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    # A plain check (something@something); Supabase does the full one. No email-validator dependency.
    email: str = Field(min_length=3, max_length=254, pattern=r"^[^@\s]+@[^@\s]+$")
    password: str = Field(min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    refresh_token: str = Field(min_length=1, max_length=1024)


class SessionUser(BaseModel):
    id: str
    email: str | None


class SessionResponse(BaseModel):
    access_token: str
    refresh_token: str
    expires_in: int
    user: SessionUser


@router.get("/config")
def auth_config() -> dict[str, bool]:
    return {"enabled": config.SIGN_IN_ENABLED}


@router.post("/sign-in", response_model=SessionResponse)
def sign_in(body: SignInRequest) -> dict:
    return supabase_auth.sign_in(body.email.strip(), body.password)


@router.post("/refresh", response_model=SessionResponse)
def refresh(body: RefreshRequest) -> dict:
    return supabase_auth.refresh(body.refresh_token)


@router.post("/sign-out", status_code=204)
def sign_out(authorization: Annotated[str | None, Header()] = None) -> Response:
    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[len("bearer "):].strip() or None
    supabase_auth.sign_out(token)
    return Response(status_code=204)
