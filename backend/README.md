# Backend

Python 3.12, FastAPI, SQLAlchemy 2, Alembic. See `../MASTER.md` for the full picture.

## Run it locally

Needs Python 3.12 (what CI uses; 3.13 also works). Check with `python --version`. On Windows, if several
versions are installed, create the environment with `py -3.12 -m venv .venv` instead of the second line.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate            # Windows PowerShell or cmd: .venv\Scripts\activate
                                     # Windows Git Bash: source .venv/Scripts/activate
pip install -r requirements-dev.txt
cp .env.example .env                 # Windows: copy .env.example .env
alembic upgrade head                 # creates the tables (SQLite file by default); runs 0001 to 0003
uvicorn app.main:app --reload        # http://localhost:8000/docs ; stop it with Ctrl+C
```

- PowerShell refuses `activate` with "running scripts is disabled": run
  `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, then activate again.
- On Windows the first request to `localhost` can take about 2 s (it tries IPv6 first; the server listens on
  IPv4). `http://127.0.0.1:8000/docs` answers at once.
- In every new terminal: `cd backend` and activate again before running anything.

**Run exactly one uvicorn process** (no `--workers` above 1, here or in deployment). The cap on
active runs (`MAX_ACTIVE_RUNS`) is enforced with a lock inside the process, so two server processes
could each accept runs up to the cap. The GA itself still uses several processes
(`MAX_WORKER_PROCESSES`), started by the one server process.

**Rate limit.** `POST /runs` accepts at most `RATE_LIMIT_RUNS_PER_MINUTE` requests (default 10, 0 = off) per
client IP in any 60-second window; above it the answer is 429 `rate_limited` with a `Retry-After` header. The
count is kept in memory in the one server process. `CLIENT_IP_SOURCE` chooses which address is counted:
`connection` (the default, right locally), `xff_last` or `header:<Name>`. Behind a proxy the connection address
is the proxy's, so all users would share one limit; on Render the setting is `header:True-Client-IP`, and
`../docs/DEPLOYMENT.md` ("Client address and the rate limit") explains why and how to check another host.

## Processes on Windows

What runs: the uvicorn **server** process, and up to `MAX_WORKER_PROCESSES` **GA workers**, started with the first
run and then kept waiting for the next one. With `--reload` there is also a **reloader** process, and the server
is its child. Inside a virtual environment each of them can show up twice in Task Manager (the `.venv` launcher
`python.exe` plus the real `python.exe`).

- **Stop with Ctrl+C** in the terminal that runs the server. That ends everything within a second: the server,
  the reloader and every GA worker, also one that is in the middle of a run (checked with and without
  `--reload`, also after a reload). A GA worker may print a `KeyboardInterrupt` traceback while stopping; that
  is harmless.
- **Hard kill** (Task Manager, `Stop-Process`, a crash): GA workers notice within about 2 s that their server is
  gone and exit by themselves. A result they were about to save is ignored.
- **`--reload` is for development only** (the deployment command in `Procfile` has no `--reload`). Two ways it
  can leave something behind: if the reloader process is killed hard, its server child keeps running and keeps
  port 8000 busy; and if the server was started from a tool that ignores Ctrl+C (some IDE run buttons and
  background shells), a reload never finishes, because on Windows the reloader stops the old server with a
  Ctrl+C. Start it from a normal terminal.

**Spot leftovers** (PowerShell):

```powershell
Get-CimInstance Win32_Process -Filter "Name='python.exe'" |
  Where-Object { $_.CommandLine -match 'uvicorn|spawn_main' } |
  Select-Object ProcessId, ParentProcessId, CommandLine
Get-NetTCPConnection -LocalPort 8000 -State Listen    # who holds the port
```

`spawn_main(parent_pid=N)` in a command line marks a GA worker or a `--reload` server; N is the process that
started it. With `--reload`, the port can show the reloader's id even after the reloader is gone; the process
that really holds it is the one with `spawn_main(parent_pid=<that id>)`.

**End a leftover by hand**, after checking its command line is this project's: `Stop-Process -Id <ProcessId>`
in PowerShell, `taskkill /PID <ProcessId> /F` in cmd, or Task Manager > Details > `python.exe` > End task.

## Check your work (run before every pull request)

```bash
ruff check .
pytest                               # everything, as CI runs it (a few minutes)
pytest -m "not slow"                 # quick local run without the slow tests (about 15 s)
```

Tests that take about 5 s or more are marked `slow` (`pyproject.toml`). CI always runs all of them.

With only `requirements-dev.txt` installed (as in CI), 8 tests are **skipped**: they need `openpyxl` or `ortools`,
which are research-only (`requirements-research.txt`, `../docs/DECISIONS.md` "Research-only dependencies").
That is expected. To run them too: `pip install -r requirements-research.txt`.

## Guest-run cleanup

Guest runs (no owner) that finished more than `GUEST_RUN_RETENTION_DAYS` days ago (default 7, 0 = keep them)
are deleted every time the server starts. Queued and running runs and runs that belong to a user are never
deleted. To run it by hand against the database in `.env`:

```bash
python -m app.scripts.cleanup              # uses GUEST_RUN_RETENTION_DAYS
python -m app.scripts.cleanup --days 30
```

## Layout

| Folder | Purpose | Rule |
|---|---|---|
| `app/api/` | HTTP endpoints, error format | thin: no business logic |
| `app/schemas/` | Pydantic models = the API contract | must match `../contracts/` |
| `app/services/` | run lifecycle, solver glue | the only place that connects API, GA and DB |
| `app/ga/` | the genetic algorithm | PURE Python, no web/DB imports |
| `app/ml/` | recommender interface, rule-based version | PURE Python |
| `app/db/` | SQLAlchemy models and session | tables change only via Alembic |
| `app/scripts/` | small command-line tools (`python -m app.scripts.cleanup`) | call `app/services/`, no logic of their own |
| `alembic/versions/` | migrations | never edit a merged migration |
| `ml_training/` | ML training scripts (AI engineer) | not imported by `app/` |

## Database changes

```bash
alembic revision -m "describe the change"   # then edit the new file in alembic/versions/
alembic upgrade head
```
Never change tables by hand in the Supabase dashboard.

## Using Supabase

Optional. Without it, the app uses a local SQLite file.

### Setup

1. In the Supabase dashboard, open the project's connection settings and copy the **session pooler** string.
2. Put it in `backend/.env` (never in git, chat or a screenshot):

   ```
   DATABASE_URL=postgresql://postgres.<project-ref>:<url-encoded-password>@<pooler-host>:5432/postgres?sslmode=require
   ```

   URL-encode special characters in the password (for example `@` becomes `%40`). Save the file.
3. From `backend/`, with the virtual environment active:

   ```bash
   alembic upgrade head
   alembic current                  # should show: 0003 (head)
   uvicorn app.main:app
   ```

4. Sign-in (optional). Add the project's address to `backend/.env`:

   ```
   SUPABASE_URL=https://<project-ref>.supabase.co
   ```

   Find it in the dashboard under Project settings > Data API (Project URL); the ref is the same as in
   `DATABASE_URL`. The backend only needs this address: it checks tokens with the project's public keys and
   never needs the secret (`service_role`) key. Without `SUPABASE_URL`, every request is a guest.

Run only one server against the same database. Every server start marks all `queued` and `running` runs as
failed (`server_restarted`), including runs that belong to another server.

### Which connection string

| Connection | Port | Use |
|---|---|---|
| Session pooler | 5432 | Yes, locally and on a server. Works over IPv4 and with prepared statements. |
| Direct | 5432 | Only from a network with IPv6; the host has no IPv4 address on the free plan. |
| Transaction pooler | 6543 | No. psycopg prepares repeated statements and this mode does not support them. |

### Problems and what to do

- **Project paused.** Free projects pause after about a week of low activity. Open the project in the dashboard,
  press Resume or Restore and wait until it is healthy (possible for up to one year after the pause). This is the
  likely cause of the failed first connection on 2026-11-24: a timeout, then
  `(EAUTHQUERY) ... connection to database not available`.
- **`(ECIRCUITBREAKER) ... new connections are temporarily blocked`.** Caused by repeated failed attempts. Stop
  retrying, fix the cause and wait a few minutes.
- **SSL.** Without `sslmode`, the driver uses `prefer`, which may fall back to an unencrypted connection. Use
  `sslmode=require`. It enforces encryption but does not verify the server certificate.
- **IPv6.** If the direct host cannot be resolved or reached, the network has no IPv6. Use the session pooler.
- **Timezone.** The database runs in UTC and timestamps are stored with a timezone. Nothing to configure.
- **`No module named 'app'`.** Run alembic from `backend/`; `alembic.ini` adds that folder to the import path.
- **Connection limit.** The server process opens at most 5 connections (pool 3 plus overflow 2) and each GA worker
  at most 1 (pool 1 plus overflow 0): 7 in total with 2 workers (`DB_*` settings in `.env.example`). Supabase
  documents a default pool of 15 for the free plan. Check the project's value in the dashboard.
- **Latency.** Each round trip to the database costs about 70 ms from the development machine (measured on
  2026-12-01; it was about 300 ms earlier, so it depends on the network). `GET /runs/{id}` needs exactly one: read
  requests run in autocommit (no `BEGIN` or `ROLLBACK`), and a pooled connection is pinged only after 30 s idle
  instead of on every checkout (`app/db/session.py`). A new connection (TCP, TLS, login) costs about 430 ms, which
  is why the pool keeps them open. Progress is written from a background thread, so the GA does not wait for the
  database. Host the backend close to the database region.
- **Server killed during a run.** Each GA worker checks every 2 s that the server is still alive and exits when it
  is not. A run that ends in those 2 s may still try to write; the write is ignored, and the next server start
  marks the run failed (`server_restarted`).

### Access

Row level security is enabled on `runs` with no policies, and the public `anon` and `authenticated` roles have no
privileges on it. The backend connects as the table owner. The `service_role` key bypasses row level security: keep it secret.
