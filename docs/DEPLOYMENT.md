# Deployment (backend on Koyeb)

The backend runs on Koyeb's free instance in Frankfurt, next to the Supabase database (also Frankfurt). The
frontend deployment belongs to Track B and is not covered here (docs/DECISIONS.md, D12).
Koyeb docs read on 2026-12-05; the free-plan terms change often, so check them again before relying on them.

## Host

| | Koyeb free instance |
|---|---|
| Size | 512 MB RAM, 0.1 vCPU, 2 GB disk; one free instance per organization; a web service only |
| Region | Frankfurt (`FRA`); the free instance runs only in Frankfurt or Washington, D.C. |
| Sleep | Scales to zero after 1 hour without traffic (cannot be turned off); wakes on the next request in 1 to 5 s (Koyeb's figure). HTTP/2 requests cannot wake it |
| HTTP timeout | 100 s per request (fine: `POST /runs` returns at once, the GA runs in the background) |
| Build | Python buildpack in the `backend/` work directory: `.python-version` (3.12.16), `requirements.txt`, `Procfile` |
| Credit card | to be confirmed at sign-up |

**Measured on the deployed service: pending (step 4 of task A.4.2).**

## Before the first deploy

1. **Database migrated:** the Supabase database must be at the latest Alembic migration. From `backend/`, with
   `DATABASE_URL` in `backend/.env`, run `alembic current`; if it is not at `head`, run `alembic upgrade head`.
   Koyeb does not run migrations.
2. **Code pushed:** the code to deploy must be on `main` on GitHub (Koyeb builds from the repository, not from a
   local folder).

## Step by step (Koyeb control panel)

1. **Account.** Create the Koyeb account. If it asks for a card, note it in the Host table above.
2. **Database URL as a secret.** Open **Secrets** → **Create secret**:
   - name: `DATABASE_URL`;
   - value: the Supabase **session pooler** connection string, ending in `?sslmode=require` (Supabase:
     Project settings → Database → Connection string → Session pooler).

   You type it there yourself; it never goes into the repository.
3. **New service.** **Create Service** → **Web Service** → **GitHub**, then choose the repository.
   - If Koyeb cannot see it, install the Koyeb GitHub app for that repository when Koyeb asks.
   - Branch: `main`.
4. **Builder.**
   - Builder: **Buildpack**.
   - **Work directory:** open the **Builder** section, switch **Override** on, and enter `backend`. Only that
     folder is built.
   - **Run command:** leave it empty, so the `Procfile` is used:
     `web: uvicorn app.main:app --host 0.0.0.0 --port $PORT --no-proxy-headers`. A run command set here would
     take precedence over the Procfile.
5. **Instance and region.**
   - Instance type: **Free**.
   - Region: **Frankfurt**.
6. **Environment variables.** **Environment variables and files** → **Bulk Edit**, then paste the block from
   "Environment variables" below. Replace `<project-ref>` with your Supabase project's reference.
7. **Port.** **Exposed ports:** port `8000`, protocol HTTP, path `/`, public. Do not set `PORT` yourself:
   Koyeb sets it to the lowest exposed port.
8. **Health check.** Under **Health checks**, choose **Customize health check**, then set:
   - protocol: HTTP;
   - port: `8000`;
   - path: `/health`.

   The default check is TCP only.
9. **Autodeploy.** In **Source**, check the **Autodeploy** box if you want every push to `main` to redeploy.
   Koyeb turns it on by default only for repositories owned by your GitHub organization.
10. **Deploy.** Click **Deploy** and watch the build log, then the runtime log. A healthy start shows uvicorn's
    "Application startup complete" and a passing health check.
11. **Note the URL.** The service gets an address like `https://<service>-<org>.koyeb.app`.

## Environment variables

Paste into **Bulk Edit** (one `NAME=value` per line):

```
DATABASE_URL={{ secret.DATABASE_URL }}
SUPABASE_URL=https://<project-ref>.supabase.co
ALLOWED_ORIGINS=http://localhost:5173
CLIENT_IP_SOURCE=xff_last
RUN_EXECUTOR=process
MAX_WORKER_PROCESSES=1
MAX_ACTIVE_RUNS=2
MAX_RUN_SECONDS=60
DB_POOL_SIZE=3
DB_MAX_OVERFLOW=2
DB_WORKER_POOL_SIZE=1
DB_WORKER_MAX_OVERFLOW=0
RATE_LIMIT_RUNS_PER_MINUTE=10
GUEST_RUN_RETENTION_DAYS=7
```

| Variable | Value | Why |
|---|---|---|
| `DATABASE_URL` | the Koyeb secret | The only secret. Session pooler, `sslmode=require` (DECISIONS: Database). Never in the repository |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` | Turns on sign-in (token checks). A public address, not a secret |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | CORS: only the local frontend for now. Add the frontend's address when Track B deploys it |
| `CLIENT_IP_SOURCE` | `xff_last` | The rate limit counts the address Koyeb's proxy appends; see "Client address" below |
| `RUN_EXECUTOR` | `process` | The GA runs in a separate worker process (the default; set explicitly) |
| `MAX_WORKER_PROCESSES` | `1` | One GA worker: 0.1 vCPU and 512 MB do not fit two Python interpreters running the GA |
| `MAX_ACTIVE_RUNS` | `2` | One run computing and one waiting; a third gets 429 `too_many_active_runs` |
| `MAX_RUN_SECONDS` | `60` | The GA's time limit (the default) |
| `DB_POOL_SIZE`, `DB_MAX_OVERFLOW` | `3`, `2` | Server process: at most 5 connections |
| `DB_WORKER_POOL_SIZE`, `DB_WORKER_MAX_OVERFLOW` | `1`, `0` | The worker: 1 connection. Total 5 + 1 = 6, under the free pooler's limit of 15 |
| `RATE_LIMIT_RUNS_PER_MINUTE` | `10` | `POST /runs` per client address per minute |
| `GUEST_RUN_RETENTION_DAYS` | `7` | Guest runs older than this are deleted at start-up (a start-up happens after every wake) |

**Not set:**
- `PORT`: Koyeb sets it.
- `FORWARDED_ALLOW_IPS`: uvicorn runs with `--no-proxy-headers`, so it would be ignored.
- `MAX_BODY_BYTES`: the default, 1 MB, applies.

## Client address and the rate limit

**How the client address is chosen:**
- **No header rewriting by uvicorn.** It runs with `--no-proxy-headers`, so it never rewrites the connection
  address from a header. Without that flag, uvicorn would read `X-Forwarded-For` from trusted proxies by default.
- **Only the rate limiter reads the address** (`app/services/rate_limit.py`, `client_key`). With
  `CLIENT_IP_SOURCE=xff_last` it counts the **last** entry of `X-Forwarded-For`, over all header lines, and
  falls back to the connection address when there is none.

**Why this is safe on Koyeb:**
- **Koyeb's proxy appends the real address.** Its edge network sets `X-Forwarded-For` and appends "the IP which
  was used to connect to Koyeb to the end of the header" (Koyeb docs, Edge network → Headers that Koyeb sets).
  So the last entry is always written by Koyeb, never by the client.
- **A spoofed address does not reach the last position.** A client that sends `X-Forwarded-For: 6.6.6.6`
  arrives as `6.6.6.6, <its real address>`, and the limiter still counts the real address.
- **The proxy is the only way in.** Koyeb blocks every port except the exposed one, which is served through
  that proxy, so nobody can bypass it and send the header straight to the app.

**This would NOT be safe on a host whose proxy does not append** (one that passes the client's header through
unchanged, or replaces it in a way you cannot rely on), or where the app can also be reached directly. There the
last entry would be the client's own text, and every request with a new made-up address would get a fresh
bucket. On such a host use `CLIENT_IP_SOURCE=connection`, or that host's own client-address header. The same
applies to Koyeb if its documented behaviour ever changes.

**Not trusting `*`:** with `--proxy-headers --forwarded-allow-ips="*"`, uvicorn would trust every entry of
`X-Forwarded-For`. That is how a client could choose its own address, so this setup avoids it.

## Redeploy

- **With autodeploy on:** push to `main`, and Koyeb rebuilds and redeploys.
- **Manually:** open the service in the control panel and choose **Deploy with build**; **Deploy without
  rebuild** applies changed variables only. From the CLI: `koyeb services redeploy <service>`.
- **Logs:** the service's logs in the control panel, or `koyeb services logs <service>` (tails).
- **New migrations:** before a redeploy that needs one, run `alembic upgrade head` from `backend/` against the
  Supabase database first.

## Restore a paused Supabase project

- **When Supabase pauses it:** free projects are paused after 1 week of inactivity ("Free projects are paused
  after 1 week of inactivity", Supabase pricing). Supabase does not define what counts as activity.
- **What you see:** while paused, the backend cannot reach the database, so run requests fail with a server
  error.
- **To restore:**
  1. Open the project in the Supabase dashboard (Studio) and click **Restore project** on its dashboard page.
  2. Wait until the project shows as active (Supabase does not state how long it takes).
  3. Redeploy the backend, or wait for its next wake, so that it opens fresh database connections.
- **The time limit:** a paused project can be restored from Studio for 1 year ("users have a 1-year window to
  restore the project"). After that, only its backups and Storage files can be downloaded.

## Measured numbers

Pending: filled in after the deploy test (A.4.2 step 4).
