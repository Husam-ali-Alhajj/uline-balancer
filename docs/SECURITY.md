# Security checklist

Each item was checked by running it, not by reading the code alone. Results show status codes and yes/no answers
only; no key, password, token or URL is written here. Re-run the checks after any change to authentication,
CORS, limits, logging or the database, and update the date.

Setup used: the backend on this development machine, a real uvicorn server, a local SQLite database for items
2 to 4 and the Frankfurt Supabase project for items 1, 5 and 7, with the two test users. MASTER.md section 11
lists the rules these items check.

| # | Item | Result | Date |
|---|---|---|---|
| 1 | Publishable key against the Supabase REST address for `runs` | Read: **401**. Insert: **401**. Both refused | 2026-12-01 |
| 2a | CORS preflight from the allowed origin (`http://localhost:5173`), asking for POST and DELETE with `Authorization` and `Content-Type` | **200** for both; `Access-Control-Allow-Origin` is that origin; `Authorization` is in the allowed headers | 2026-12-01 |
| 2b | CORS preflight from another origin (`http://evil.example`) | **400** "Disallowed CORS origin" for both; no `Access-Control-Allow-Origin` | 2026-12-01 |
| 2c | Plain `GET /health` with an `Origin` header | Allowed origin gets `Access-Control-Allow-Origin`; another origin does not | 2026-12-01 |
| 2d | Origins come only from `ALLOWED_ORIGINS`; no wildcard | Yes: one source (`config.py`), no `*`, no origin regex, no credentials (also tested in `tests/test_cors.py`) | 2026-12-01 |
| 3a | Body size limit (1.1 MB body, limit 1,000,000 bytes) | **413** `payload_too_large` | 2026-12-01 |
| 3b | 50-task limit (51 tasks) | **422** `validation_error`, field `tasks` | 2026-12-01 |
| 3c | GA settings limits: `tournament_size` 21, `elitism_count` 21, `population_size` 501, `max_generations` 1001, `tournament_size` > `population_size`, `elitism_count` >= `population_size` | **422** `validation_error` for all six, each naming its field | 2026-12-01 |
| 3d | Rate limit on `POST /runs` (10 per IP per 60 s) | The 11th `POST /runs` in a minute: **429** `rate_limited`, `Retry-After: 60`. Every `POST /runs` counts, including ones refused with 413 or 422 | 2026-12-01 |
| 4 | Error responses contain no stack trace, file path or SQL | 18 error bodies checked (413, 422 x8, 404 x4, 405, 401, 429, 400 x2): none contains a trace, a path, SQL or a library name. All are in the standard format except Starlette's refused-preflight text "Disallowed CORS origin". An unexpected exception: see 4b | 2026-12-01 |
| 4b | Unexpected exception (a test-only route that raises, `tests/test_unexpected_errors.py`) | **500** `{"error": {"code": "internal_error", "message": "Unexpected server error", "details": []}}`; the allowed origin still gets `Access-Control-Allow-Origin`, another origin does not; the body has no traceback, exception text, path or SQL; the traceback is logged on the server. Without the catch middleware the same test fails | 2026-12-02 |
| 5a | Code logs no headers, tokens or settings | 7 log calls (5 in `run_service.py`, 2 in `main.py`); they log run ids, error codes, a count and server-side tracebacks. Nothing logs headers, tokens, settings or `DATABASE_URL` | 2026-12-02 |
| 5b | Logs at DEBUG: one signed-in run created, read, listed and deleted, plus one bad token; every logger at DEBUG, SQLAlchemy and psycopg included (185 lines) | Not found in the log: the access token, its signature, `DATABASE_URL`, the database password (plain or URL-encoded), the publishable key, either test user's password, the word "authorization". Found: the database host name (psycopg at DEBUG; public, not a secret). SQLAlchemy at DEBUG also logs row values (run inputs, owner ids), so it stays off in production | 2026-12-01 |
| 6a | `.env` untracked | `backend/.env` and `frontend/.env` are not tracked and are ignored by `.gitignore` | 2026-12-01 |
| 6b | Nothing secret in the git history (45 commits, all branches) | The real database URL and password, the publishable key, the test users' passwords and the project ref: none present. Patterns: 2 Postgres URLs with a password, both placeholders (`<password>`); 0 `sb_secret_`, 0 `sb_publishable_` values, 0 JWTs, 0 private keys | 2026-12-01 |
| 7 | RLS on, no policies | `runs` and `alembic_version`: RLS on, 0 policies; roles `anon` and `authenticated` have neither SELECT nor INSERT privilege on either table | 2026-12-01 |
| 8 | Known vulnerabilities in dependencies (`pip-audit` 2.10.1, run once from a throwaway environment, not added to the requirements) | `requirements.txt`, `requirements-dev.txt`, `requirements-ml.txt`: no known vulnerabilities. The installed development environment had two older indirect packages with advisories (`certifi` 2026.7.22, `opentelemetry-api` 1.45.1); a fresh install from the requirements already gets fixed versions. After updating them locally (`certifi` 2026.10.18, `opentelemetry-api` 1.45.2) the environment also has no known vulnerabilities | 2026-12-02 |

## Rate limit

`POST /runs` accepts at most `RATE_LIMIT_RUNS_PER_MINUTE` requests (default 10, 0 = off) per client IP in any
60-second window (`app/services/rate_limit.py`). The count is kept in memory in the one server process. Which
address counts is the setting `CLIENT_IP_SOURCE`: the connection address by default (local runs), and on Render
`header:True-Client-IP`, the address Render's edge sets and a client cannot override. Uvicorn runs with
`--no-proxy-headers`, so it never takes an address from `X-Forwarded-For`. Measured and explained in
`docs/DEPLOYMENT.md`, "Client address and the rate limit".

## Not covered yet

- The deployed CORS origin: the frontend is not deployed yet, so `ALLOWED_ORIGINS` is only `http://localhost:5173`
  (`docs/DECISIONS.md`, D12). The backend itself is served over HTTPS by Render.
