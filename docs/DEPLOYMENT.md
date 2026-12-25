# Deployment (backend and frontend on Render)

The backend runs as a Render **free web service** in **Frankfurt (EU Central)**, next to the Supabase database
(also Frankfurt): `https://uline-balancer-api.onrender.com`. The frontend is a Render **Static Site**:
`https://uline-balancer.onrender.com` (see "Frontend (Static Site)"). Everything else below is about the backend; it
was set up and measured on 2026-12-07. The backend's settings and environment variables were checked by hand against
the Render dashboard on 2026-12-15 (task A.5.7); `ALLOWED_ORIGINS` and `SUPABASE_PUBLISHABLE_KEY` were updated here
on 2026-12-24, after the frontend was deployed.

## Frontend (Static Site)

| Setting | Value |
|---|---|
| Address | `https://uline-balancer.onrender.com` |
| Root directory | `frontend` |
| Build command | `npm ci && npm run build` |
| Publish directory | `dist` |
| `VITE_API_URL` | `https://uline-balancer-api.onrender.com`. Read at build time, so a change needs a new build; without it the build stops |
| `NODE_VERSION` | `22` |
| Rewrite | `/*` to `/index.html` (action: Rewrite), so that opening or refreshing a page such as `/examples` works |

Everything in a `VITE_` variable ends up in the public site, so never put a secret in one.

**Vercel is not used.** `frontend/vercel.json` holds the same rewrite for Vercel; Render ignores it, so it is harmless.

## Host

| | Render free web service |
|---|---|
| Plan and region | Free; Frankfurt (EU Central) |
| Sleep | Spins down after 15 minutes without traffic; the next request waits for it to start again: 28 s, 32 s and once more than 90 s ("Measured numbers"). **Before a demo, open `/health` 1 to 2 minutes beforehand** and wait until it answers |
| Build | From GitHub, branch `main`, root directory `backend/` |
| Auto-deploy | **Off**: every deploy is started by hand (see "Redeploy") |
| Health check | `/health` |

**Render ignores the `Procfile`.** The start command is a setting of the service (below). `backend/Procfile`
stays for hosts that read it, with the same command.

## Service settings

| Setting | Value |
|---|---|
| Root directory | `backend` |
| Build command | `pip install -r requirements.txt` |
| Start command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT --no-proxy-headers` |
| Health check path | `/health` |
| Python | `PYTHON_VERSION` environment variable (matches `backend/.python-version`) |
| Auto-deploy | Off |

`--no-proxy-headers` matters: uvicorn reads `X-Forwarded-For` from trusted proxies by default and would then
rewrite the connection address. With the flag it never does; the app chooses the client address itself (see
"Client address").

## Before a deploy

1. **Database migrated:** the Supabase database must be at the latest Alembic migration. From `backend/`, with
   `DATABASE_URL` in `backend/.env`, run `alembic current`; if it is not at `head`, run `alembic upgrade head`.
   Render does not run migrations.
2. **Code pushed:** the code to deploy must be on `main` on GitHub. Render builds from the repository.

## Environment variables

Set in the service's **Environment** page; `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are typed
there by hand and never go into the repository.

| Variable | Value | Why |
|---|---|---|
| `DATABASE_URL` | Supabase **session pooler** string, `?sslmode=require` | The only secret (DECISIONS: Database) |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` | Turns on sign-in (token checks). Public, not a secret |
| `SUPABASE_PUBLISHABLE_KEY` | the project's publishable key (`sb_publishable_...`) | Needed with `SUPABASE_URL` for the sign-in endpoints; without both, every visitor is a guest. Public; never the secret key |
| `ALLOWED_ORIGINS` | `https://uline-balancer.onrender.com` | CORS: the deployed frontend. The local frontend uses a local backend |
| `CLIENT_IP_SOURCE` | `header:True-Client-IP` | The rate limit counts the client address Render's edge sets; see "Client address" |
| `RUN_EXECUTOR` | `process` | The GA runs in a separate worker process |
| `MAX_WORKER_PROCESSES` | `1` | One GA worker: the free instance has a small share of one CPU |
| `MAX_ACTIVE_RUNS` | `2` | One run computing and one waiting; a third gets 429 `too_many_active_runs` |
| `MAX_RUN_SECONDS` | `60` | The GA's time limit |
| `WHATIF_BUDGET_SECONDS` | `5` (default) | Extra time per run for the what-if recommendations, after the GA; checks that do not fit are skipped. 0 = off |
| `DB_POOL_SIZE`, `DB_MAX_OVERFLOW` | `3`, `2` | Server process: at most 5 connections |
| `DB_WORKER_POOL_SIZE`, `DB_WORKER_MAX_OVERFLOW` | `1`, `0` | The worker: 1 connection. Total 6, under the free pooler's limit of 15 |
| `RATE_LIMIT_RUNS_PER_MINUTE` | `10` | `POST /runs` per client address per minute |
| `GUEST_RUN_RETENTION_DAYS` | `7` | Guest runs older than this are deleted at start-up (a start-up happens after every spin-down) |
| `PYTHON_VERSION` | the version in `backend/.python-version` | Render's Python version |

Not set: `PORT` (Render sets it), `FORWARDED_ALLOW_IPS` (ignored with `--no-proxy-headers`), `MAX_BODY_BYTES`
(the default, 1 MB), and `ULINE_RECOMMENDER`: unset means the rule-based recommender, which the demo uses by
decision (`docs/DECISIONS.md`, "Recommendation model (AI merge)"); the trained model is opt-in.

## Client address and the rate limit

The rate limiter is the only code that reads a client address (`app/services/rate_limit.py`, `client_key`,
setting `CLIENT_IP_SOURCE`). What Render passes on was measured on 2026-12-07 with a temporary log line that
recorded salted hashes of the headers (never the addresses), from two networks (home Wi-Fi and a phone hotspot),
with fake headers added:

| What the app sees | Measured | Usable as the client key? |
|---|---|---|
| Connection address | The same for every request from both networks: one Render proxy (uvicorn logs it as `127.0.0.1`) | **No**: with `connection`, all clients share one bucket |
| Last `X-Forwarded-For` entry | A Render proxy, not the client: one value appeared for both networks, and it changed between requests (two values in turn) | **No**: `xff_last` mixes clients and splits one client over two buckets |
| First `X-Forwarded-For` entry | The client, but a client's own `X-Forwarded-For: 8.8.8.8` is put in front of it | **No**: the client can choose it |
| `True-Client-IP` | Set by Render's edge: one value per network on every request; a client's `True-Client-IP: 6.6.6.6` was replaced by the real value | **Yes** |
| `CF-Connecting-IP` | Same value as `True-Client-IP`; a request that sends its own `CF-Connecting-IP` is refused at the edge with **403** ("error code: 1000") and never reaches the app | Yes (not used) |

**Setting: `CLIENT_IP_SOURCE=header:True-Client-IP`.** Verified live with a limit of 1 per minute:
- **Wi-Fi:** the first request was accepted (422 for its empty body), the second refused (429).
- **Fake headers:** a fake `True-Client-IP` and a fake `X-Forwarded-For` from the same network were both refused
  (429), so neither gives a fresh bucket.
- **A second network gets its own bucket:** after switching to the hotspot, a request was accepted 5 s after
  the Wi-Fi bucket's, and from then on the hotspot got exactly one accepted request per minute.

Repeated on 2026-12-08, with the limit set to 1 and restored to 10 afterwards:
- **Wi-Fi, 20:52:18 to 20:52:19:** request 1 → 422 (accepted), request 2 → 429, request 3 with a fake
  `True-Client-IP: 6.6.6.6` → 429.
- **Switching to the hotspot proved nothing:** the switch happened just as the Wi-Fi bucket's minute ended, so
  the first hotspot request being accepted (20:53:21) would also fit a shared bucket.
- **The switch back to Wi-Fi was conclusive,** with a request every 3 s:
  - the hotspot was accepted at 20:56:39 and 20:57:41, about once a minute;
  - after the switch, Wi-Fi was accepted at **20:58:15**, 34 s after the hotspot's last one, so it has its own
    bucket;
  - from then on there was one accepted request a minute (20:59:19, 21:00:21) and the hotspot series stopped.

**Why this is safe on Render:** Render's edge sets `True-Client-IP` and replaces a value the client sent, and the
service can only be reached through that edge (`*.onrender.com`). If the header were ever missing, the key falls
back to the connection address: one shared bucket, which is stricter, not looser.

**Not safe on another host** unless its edge does the same: there a client could send any `True-Client-IP` and
get a fresh bucket each time. Check that host's headers the same way before choosing a setting; `connection` is
right only when nothing sits in front of the app.

## Measured numbers

From the development laptop on home Wi-Fi to the service in Frankfurt, 2026-12-07.

| Measurement | Result |
|---|---|
| Cold starts (first request after the service had spun down) | Observed three times on 2026-12-07/08: **27.8 s** and **32.4 s** (the second after 16.5 idle minutes; connection 0.04 s, the rest waiting for the service to start), and once **no answer within 90 s** (the request timed out; a retry right after answered at once). Warm requests right after a wake took 0.12 to 0.15 s |
| Warm `GET /health` | median 85 ms (77 to 209 ms, 15 requests) |
| Database read on the host | about 11 ms: warm `GET /runs/{id}` median 89 ms against `GET /health` median 79 ms, measured together (only the first touches the database) |
| 6-task example (`contracts/examples/six_task_input.json`) | Succeeded with 3 stations, the same solution as `six_task_result.json`. 4.7 s end to end, of which 4.2 s was the worker process starting (first run after a start-up) and 0.17 s the run itself |
| 50-task run, default GA settings (`ga_quality.make_instance("mixed", 50, 0)`, C = 20) | Succeeded with 29 stations. **10.9 s** on the server (`started_at` to `finished_at`), 11.4 s end to end; about 14 times the development laptop's 0.76 s median for this kind of instance (`docs/results/timing_machine_dependent.md`) |
| Bad input (`{}`, broken JSON, unknown run id) | 422 `validation_error`, 422 `validation_error`, 404 `not_found`: all in the standard `{"error": {"code", "message", "details"}}` format, no stack trace |
| Disallowed origin (`https://evil.example`) | CORS preflight refused (400) and no `Access-Control-Allow-Origin` on any response; `http://localhost:5173` is allowed |
| Sign-in (test user A, a real Supabase token) | All 10 checks passed: A lists and reads its own run; a broken token gets 401 `invalid_token`; a guest gets 404 reading or deleting A's run; A deletes it (204), then 404 |
| Smoke test (`scripts/smoke_test.py`, `docs/DEMO_CHECKLIST.md`) | **2026-12-09, against Render with `--sign-in`: 11 passed, 0 failed.** Earlier, without a token: 8 passed, 0 failed, both locally and on Render |

**After the GA worker warm-up** (commit `e81e385`, deployed 2026-12-08 22:13; same laptop and network). The
server now starts one GA worker and runs a tiny warm-up job at start-up, so the first user run no longer waits for
the worker process (4.2 s in the 6-task row above). End to end = `POST /runs` until `GET /runs/{id}` says
`succeeded`, polled every 0.1 s; server time = `started_at` to `finished_at`.

| Measurement | Result |
|---|---|
| 6-task example, **first run after the deploy** | Succeeded with 3 stations. **0.87 s** end to end (was 4.7 s); 0.19 s from `created_at` to `started_at`, 0.29 s server time. Measured about 1 minute after the deploy went live |
| 6-task example, warm runs | 8 runs, all succeeded with 3 stations. End to end median **0.75 s**, range 0.33 to 2.60 s. In the first 5 runs (the other 3 did not record it): 0.02 s from `created_at` to `started_at` and 0.17 to 0.26 s server time. The two slow runs (2.60 s, 2.01 s) lost the time outside the server, like one warm `GET /health` of 1.75 s in the same minutes; split timing of three later runs: `POST` 0.13 to 0.16 s, each `GET` 0.10 to 0.37 s. Target under 1.5 s: met by 6 of 8 runs and by the median. With the frontend's 1.5 s polling, the user sees the result at the first poll |
| 50-task run, default GA settings (same instance as above) | Succeeded with 29 stations, `stop_reason` **`max_generations`** (100 generations). **16.4 s** server time, 16.6 s end to end. Slower than the 10.9 s above with the same GA code, the same instance and the same result: the free plan's shared CPU varies; well within `MAX_RUN_SECONDS` (60) |
| Start-up logs | No warm-up failure, worker crash or pool rebuild in the hour after the deploy. The success message ("GA worker warmed up") is INFO, which the app does not log, so it does not appear |

The 10 runs of these measurements were guest runs. They were deleted the same day, directly in the database; afterwards each id answered 404.

Every run created by these tests was deleted afterwards (A's run through the API; the guest runs, which the API
cannot delete, directly in the database).

## Redeploy

Auto-deploy is off, so a push alone changes nothing.
- **New code:** push to `main`, then **Manual Deploy → Deploy latest commit** on the service page.
- **Changed variables:** edit them on the **Environment** page and choose **Save and deploy**.
- **Logs:** the service's **Logs** page.
- **New migrations:** run `alembic upgrade head` from `backend/` against the Supabase database before deploying
  code that needs them.

## Restore a paused Supabase project

- **When Supabase pauses it:** free projects are paused after 1 week of inactivity ("Free projects are paused
  after 1 week of inactivity", Supabase pricing). Supabase does not define what counts as activity.
- **What you see:** while paused, the backend cannot reach the database, so run requests fail with a server
  error.
- **To restore:**
  1. Open the project in the Supabase dashboard (Studio) and click **Restore project** on its dashboard page.
  2. Wait until the project shows as active (Supabase does not state how long it takes).
  3. Redeploy the backend, or let it spin down and start again, so that it opens fresh database connections.
- **The time limit:** a paused project can be restored from Studio for 1 year ("users have a 1-year window to
  restore the project"). After that, only its backups and Storage files can be downloaded.
