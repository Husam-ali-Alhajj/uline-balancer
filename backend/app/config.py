"""Settings, read from environment variables (and an optional backend/.env file)."""

import os
from urllib.parse import urlsplit

import jwt
from dotenv import load_dotenv

load_dotenv()


def database_url() -> str:
    """DATABASE_URL, normalised for SQLAlchemy 2 + psycopg 3.

    Local default is a SQLite file so nobody needs Supabase just to run the app.
    For Supabase use the Postgres connection string from the dashboard.
    """
    url = os.environ.get("DATABASE_URL", "sqlite:///./dev.db")
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


ALLOWED_ORIGINS = [
    o.strip()
    for o in os.environ.get("ALLOWED_ORIGINS", "http://localhost:5173").split(",")
    if o.strip()
]
RUN_EXECUTOR = os.environ.get("RUN_EXECUTOR", "process")  # "process" or "inline" (tests)
MAX_WORKER_PROCESSES = int(os.environ.get("MAX_WORKER_PROCESSES", "2"))
MAX_ACTIVE_RUNS = int(os.environ.get("MAX_ACTIVE_RUNS", "4"))
MAX_RUN_SECONDS = float(os.environ.get("MAX_RUN_SECONDS", "60"))
# Time for the what-if recommendations after the GA, in seconds (services/whatif.py); 0 = off.
WHATIF_BUDGET_SECONDS = float(os.environ.get("WHATIF_BUDGET_SECONDS", "5"))
MAX_BODY_BYTES = int(os.environ.get("MAX_BODY_BYTES", "1000000"))
GUEST_RUN_RETENTION_DAYS = float(os.environ.get("GUEST_RUN_RETENTION_DAYS", "7"))  # 0 = keep guest runs
RATE_LIMIT_RUNS_PER_MINUTE = int(os.environ.get("RATE_LIMIT_RUNS_PER_MINUTE", "10"))  # POST /runs per IP; 0 = off
# Which address the rate limiter counts (services/rate_limit.py client_key):
#   "connection": the TCP peer (default; right when nothing sits in front of the app),
#   "xff_last":   the LAST entry of X-Forwarded-For (only behind a proxy that appends the real client address
#                 and is the only way to reach the app; docs/DEPLOYMENT.md says why),
#   "header:<Name>": the value of that header, e.g. header:True-Client-IP (only when the host's proxy sets it and
#                 overwrites a value the client sent).
CLIENT_IP_SOURCE = os.environ.get("CLIENT_IP_SOURCE", "connection").strip()
if not (CLIENT_IP_SOURCE in ("connection", "xff_last")
        or (CLIENT_IP_SOURCE.startswith("header:") and CLIENT_IP_SOURCE[len("header:"):].strip())):
    raise ValueError(f"CLIENT_IP_SOURCE must be connection, xff_last or header:<Name>, not {CLIENT_IP_SOURCE!r}")

# Database connections per process (SQLAlchemy pool_size + max_overflow). The server serves the API;
# a GA worker needs one connection at a time. Total = server + MAX_WORKER_PROCESSES x worker, which
# must stay well under the Supabase pooler limit (15 on the free plan). Defaults: 3 + 2 and 1 + 0.
DB_POOL_SIZE = int(os.environ.get("DB_POOL_SIZE", "3"))
DB_MAX_OVERFLOW = int(os.environ.get("DB_MAX_OVERFLOW", "2"))
DB_WORKER_POOL_SIZE = int(os.environ.get("DB_WORKER_POOL_SIZE", "1"))
DB_WORKER_MAX_OVERFLOW = int(os.environ.get("DB_WORKER_MAX_OVERFLOW", "0"))
IN_WORKER = False  # set to True in GA worker processes by services/executor.py

# Supabase project address, e.g. https://<project-ref>.supabase.co (public, not a secret; kept in .env so no
# project id is committed). Used to verify sign-in tokens (app/auth.py). Unset: every request is a guest.
def supabase_url(raw: str) -> str:
    """Trailing slashes are dropped. Anything after the host (such as /rest/v1) would break the token issuer and
    key-page URLs, so it stops start-up instead. The value itself is never put in the message."""
    url = raw.strip().rstrip("/")
    parts = urlsplit(url)
    if parts.path or parts.query or parts.fragment:
        raise RuntimeError(
            "SUPABASE_URL must be only the project address, https://<project-ref>.supabase.co, with nothing "
            "after the host. Fix it in backend/.env."
        )
    return url


SUPABASE_URL = supabase_url(os.environ.get("SUPABASE_URL", ""))


def _is_service_role_jwt(key: str) -> bool:
    """True for the older JWT-style service_role key. Only the payload is read; nothing is verified."""
    if key.count(".") != 2:
        return False
    try:
        claims = jwt.decode(key, options={"verify_signature": False})
    except jwt.PyJWTError:
        return False
    return isinstance(claims, dict) and claims.get("role") == "service_role"


def supabase_publishable_key(raw: str) -> str:
    """The publishable key (sb_publishable_..., or the older anon key). A secret key stops start-up, because
    it would bypass row level security; the value itself is never put in the message."""
    key = raw.strip()
    if key.startswith("sb_secret_") or _is_service_role_jwt(key):
        raise RuntimeError(
            "SUPABASE_PUBLISHABLE_KEY is a secret key. Use the publishable key (sb_publishable_...) from the "
            "Supabase dashboard. Fix it in backend/.env."
        )
    return key


# Public key for calling Supabase Auth on the user's behalf (app/services/supabase_auth.py).
SUPABASE_PUBLISHABLE_KEY = supabase_publishable_key(os.environ.get("SUPABASE_PUBLISHABLE_KEY", ""))
# The /auth endpoints work only when both are set; otherwise every visitor is a guest.
SIGN_IN_ENABLED = bool(SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY)
# POST /auth/sign-in allowed per client IP in any 60-second window (429 rate_limited above it); 0 = off.
AUTH_RATE_LIMIT_PER_MINUTE = int(os.environ.get("AUTH_RATE_LIMIT_PER_MINUTE", "10"))
