# Track A report: backend, GA, integration

> **DRAFT, to be reviewed in the planning chat.** Not final text for the capstone report.

**How to read the numbers.** Every measured number in this report names its source:
- "Figure N" means figure N in `docs/results/README.md`. Its table file is named with it.
- "DEPLOYMENT: *table*" means a measured table in `docs/DEPLOYMENT.md`.

Settings and limits (such as 50 tasks or 60 s) are design values, not measurements. They come from `MASTER.md`
or the settings table in `docs/DEPLOYMENT.md`.

---

## 0. Introduction

**The problem.** A factory assembles a product in many small tasks. Some tasks must come before others. The line
must produce a given number of units per day, which sets the cycle time C: the time each station has for one
unit. Track A builds the part of the app that assigns the tasks to as few stations as possible on a
**U-shaped line**, where a station may take tasks from both ends of the process. Every solution must respect
the task order, the U-line rule and the cycle time.

**My role.** Husam Alhajj, technical lead and integration engineer. I own the backend, the genetic algorithm
(GA) and the integration of the three tracks: I review and merge their work and keep the shared contracts.

**What this chapter covers.**
1. The architecture of the app and why each part was chosen.
2. The GA: its design, its results against exact methods, and its limits.
3. The backend and its security.
4. The deployment and what was measured on it.
5. How the work was tested.
6. How AI tools were used.

> **Terms**
> - **Chain, wide and mixed graphs:** the three kinds of test problem made by the generator
>   (`backend/scripts/ga_quality.py`). Every task time is a whole number from 1 to 20, the cycle time is 20, and
>   the input order is shuffled (`docs/results/README.md`).
>   - *Chain:* each task needs the task before it, so there is one fixed order.
>   - *Wide:* each task has, with a 50% chance, one predecessor chosen at random from all earlier tasks; otherwise
>     none. This gives many tasks that can go in any order.
>   - *Mixed:* each task has one or two predecessors chosen from the five tasks just before it.
> - **N_min:** the minimum number of stations by the IE formula, ceil(total task time / C). A lower bound: no
>   solution can use fewer stations, but often no solution reaches it.
> - **LB:** a stronger lower bound, used only in this report. It also counts tasks longer than C/2, which can
>   never share a station.
> - **CP-SAT:** an exact solver from Google OR-Tools, run here on the IE document's model. Within its time limit
>   it either proves the optimum or gives a proven lower bound.
> - **Stagnation:** the GA's best solution has not improved for a set number of generations (30 by default).
> - **Best-so-far:** the best solution the GA has found in any generation. It is what the GA returns.

---

## 1. Architecture

### 1.1 Components

The app is a **modular monolith**: one FastAPI backend, with separate modules inside it.

| Component | What it does | Why this choice |
|---|---|---|
| React frontend (Track B) | Input form, U diagram, charts | Fast to start with Vite. No server-side rendering is needed |
| FastAPI backend | API, validation, run service | Validation is built in (Pydantic), and the API docs are automatic |
| GA engine (`app/ga/`) | Balances the line | Our own code, no library. The decoder and fitness are custom anyway, and the code is small enough to explain fully |
| Recommender (`app/ml/`) | Writes recommendations from the metrics | Rule-based first. A trained model is optional (section 3.8) |
| Supabase Postgres | Stores every run | A hosted database with a free tier. Plain Postgres underneath |
| Supabase Auth | Sign-in only | The frontend signs in there; the backend only checks the token |

Two modules are **pure**: the GA and the recommender. They take plain data and return plain data. They import
nothing from the web or database layers. Only `app/services/` connects them to the API and the database. This
keeps them easy to test and easy to explain.

**Only the backend talks to the database.** The frontend never reads or writes a table. The database key stays
on the server.

### 1.2 Data flow

1. The user enters tasks, times, precedence, working time and production per day.
2. The backend validates the input and computes the cycle time C = available time / production.
3. The GA assigns tasks to stations.
4. The backend checks the solution with `check_solution` (`app/services/solver.py`). An unchecked solution is
   never returned.
5. The backend computes the metrics (MASTER.md section 5) and adds the recommendations.
6. The result is stored in the `runs` table and returned to the frontend.

### 1.3 Start and poll

A 50-task run can take several seconds on the server (section 4.2). So the API does not wait for the result:

1. `POST /runs` validates the input, creates a run (`queued`), starts the solver and returns `202` with the run id.
2. A worker process sets `running`, runs the GA and stores `succeeded` or `failed`.
3. The frontend polls `GET /runs/{id}` every 1.5 s until the run is finished.

**Why:** a long run never blocks a request, and the user can reload the page and keep polling. This design is
hard to add later, so it was decided first ("Run execution" in `docs/DECISIONS.md`).

The GA is CPU-bound, so it runs in a **separate process** (`ProcessPoolExecutor`, `spawn`). The web server stays
responsive while a run computes.

On server start, any run still `queued` or `running` is marked `failed` (`server_restarted`). A run is therefore
never left waiting for ever.

---

## 2. The genetic algorithm

The design is in `docs/GA_DESIGN.md`. It follows the IE team's formulas document.

### Why a genetic algorithm

- **The problem is NP-hard.** No known method finds the optimum quickly on every problem.
- **Exact methods slow down sharply with size.** On 50-task wide and mixed graphs, CP-SAT proves the optimum on
  only 40% of instances within its limit (8 of 20 per shape). Figure 15, `cp_sat_50.md`.
- **The GA gives a good answer fast.** On 50 tasks its median runtime on the development laptop is 0.67 s.
  Figure 14, `timing_machine_dependent.md`. Section 2.2 shows how good the answers are.

### 2.1 Design

- **Chromosome.** A permutation of all task names. The order is a priority list.
- **Decoder.** It builds stations one at a time. It scans the chromosome and takes the first task that is
  eligible and fits in the remaining time. When no eligible task fits, it closes the station.
- **The U-line rule.** A task is eligible when all its predecessors are assigned (front leg) **or** all its
  successors are assigned (back leg). The rule lives only in `app/ga/placement.py`.
- **Feasible by construction.** Every permutation decodes to a feasible solution. No station load is above C,
  and the U-line rule always holds. So the GA needs no repair step and no penalty.
- **Side labels.** Inside a station, each task is labelled `front` or `back`. The labels depend only
  on the precedence graph and the stations, not on the input order. The IE team confirmed the rule.
- **Fitness.** F = N + SI / (N × C), lower is better. The second term is always below 1. So one station fewer
  always beats any smoothing gain, and the smoothness index SI only breaks ties.
- **Operators.** Tournament selection (size 3), order crossover (rate 0.8), swap mutation (rate 0.1),
  elitism (2).
- **Greedy seed.** Generation 0 is random, except for one chromosome: all tasks, largest first. Decoded, this
  is the classic greedy heuristic. It is also the greedy baseline.
- **Best-so-far.** The GA returns the best solution it has ever found. It is only replaced by a strictly
  better one.
- **Stop rules.** Checked before each new generation is built: the time limit (60 s), then stagnation
  (30 generations with no improvement), then the generation limit (100).
- **Reproducible.** All randomness uses one seeded generator. The same input and seed give the same result.

**The baseline.** Because the greedy chromosome is in generation 0 and the GA keeps its best-so-far solution,
the GA **cannot be worse than the greedy baseline, by construction**. This is a guarantee, not a measured result.

### 2.2 Results

**Key findings.** On small problems (8 to 12 tasks) the greedy start alone is already strong, and the GA finds
the optimum in almost every run. On 50-task chains the GA raises the share of optimal answers from 36.7% (greedy
alone, per instance) to 76.7% (per run). On 50-task wide graphs it found the proved optimum in every run. On
50-task mixed graphs it is on average about 1.25 stations above the proved optimum.
Figures 1, 2, 5 and 15.

All results use the GA's default settings and fixed seeds. Every solution passes `check_solution`.

**Small problems (8 to 12 tasks).** The exact optimum is known (branch-and-bound).
- The GA finds it in 808 of 810 runs (99.8%). Both misses are on 12-task mixed graphs (88/90).
  Figure 1, `quality.md`.
- The greedy start alone finds the optimum on 83.3% to 100% of instances, depending on shape and size.
  Figure 5, `quality.md`.

**50-task chains.** The exact optimum is known (dynamic programming).
- The GA finds it in 69 of 90 runs (76.7%). The mean gap is 0.23 stations. Figure 2, `quality.md`.
- The greedy start alone finds it on 11 of 30 instances (36.7%), mean gap 0.87. Figure 5, `quality.md`.

**Lower bounds.** N_min = ceil(Σt / C) is often not reachable.
- On 50-task chains, the exact optimum equals N_min on 0 of 30 instances. The means are N_min 27.40,
  LB 28.00, exact 30.43. Figure 6, `lower_bound.md`.
- LB is a stronger lower bound used only in reports. It is above N_min on 6.7% to 40% of instances.
  Figure 6, `lower_bound.md`.
- So a gap to N_min is not a gap to the optimum. On 50-task wide and mixed graphs, without an exact optimum,
  the gap to LB is only an upper bound on the GA's real gap: 0.47 (wide) and 1.48 (mixed) stations.
  Figure 3, `quality.md`.

**U-line vs straight line (exact on both).** The straight line is the same code with a stricter rule.
- 50-task chains: the U-line saves at least one station on 30 of 30 instances. Mean stations 34.90 straight,
  30.43 U-line. Figure 7, `line.md`.
- 12-task wide graphs: no saving on any instance (0 of 30). Figure 7, `line.md`.
- 50-task mixed graphs, GA on both lines (an estimate, not a proof): the U-line is better on 25 of 30
  instances. Figure 8, `line.md`.
- The IE 8-task example: 5 stations on a straight line, 4 on a U-line, both proven optimal. Figure 16.

**The IE model agrees with our checker.** The IE document's section 6 model was built in OR-Tools CP-SAT and
compared with the app's exact solver.
- 288 of 288 instances agree on all three checks: the same optimal station count, CP-SAT's solution passes
  `check_solution`, and our exact solution is feasible in the IE model. Figure 9, `agreement.md`.
- 188 stations in these optimal solutions are filled to exactly C. For 5 of them the floating-point sum is
  slightly above C. Both solvers handle these the same way. Figure 10, `agreement.md`.

**The IE benchmark workbook.** Every row is "source pending", and the cycle times are placeholders.
- CP-SAT proves the optimum on 19 of 24 rows. The GA's best equals it on 18 of those 19.
  Figure 12, `benchmark.md`.
- The miss is M1_n50 loose (see limitations).
- The two 100-task sheets are rejected by the 50-task rule (HTTP 422), as designed. Figure 13, `benchmark.md`.

**50-task wide and mixed graphs against CP-SAT.** A fresh seed set, never used in tuning. Figure 15,
`cp_sat_50.md`.
- CP-SAT proves the optimum on 8 of 20 wide and 8 of 20 mixed graphs.
- **Wide:** where proved, the GA finds the optimum in 24 of 24 runs.
- **Mixed:** where proved, the GA finds it in 0 of 24 runs. It is on average **1.25 stations above** the
  optimum.
- At the maximum settings, which use the full 60 s, the mixed gap is 0.75 stations (6 of 24 runs optimal).
  `cp_sat_50_machine_dependent.md`.
- On unproved instances only a gap to CP-SAT's bound is known: 1.17 (wide) and 1.94 (mixed). This is an
  upper bound on the real gap.

**Runtime.** 50 tasks, default settings, one process, on the development laptop (Windows 11, 24 logical CPUs):
median 0.67 s over 90 runs, at most 1.64 s. 89 of 90 runs stopped on stagnation. Figure 14,
`timing_machine_dependent.md`. These times are machine-dependent. The deployed server is slower (section 4.2).

### 2.3 Limitations

- **50-task mixed graphs.** The GA is often above the optimum (1.25 stations on average where it is known;
  Figure 15). This is reported as a known limit. No GA change is made before the feature freeze
  (`docs/DECISIONS.md`, "GA quality on 50-task graphs").
- **M1_n50 loose.** The proved optimum is 23 stations. The GA finds 24 on all three seeds, at the default and at
  the maximum settings. Figure 18, `benchmark_notes.md`.
- **The miss is a search limit, not an encoding limit.** CP-SAT's optimal solution, written as a chromosome,
  decodes to exactly its stations. This holds for all 19 proved benchmark rows ("19 of 19 reached").
  Figure 18, `benchmark_notes.md`.
- **Why the search does not find it.** The 23-station solutions are a small, isolated region. Starting from the
  optimal chromosome, one random swap keeps 23 stations in only 287 of 2000 tries (14%). Around it lies a wide
  24-station plateau where only the tie-breaker changes, which gives no direction towards 23.
  Figure 18, `benchmark_notes.md`.
- **Two fixes were tried and not kept.** One gained nothing. The other gained one station in 1 of 180 runs, for
  40% to 85% more time. Figure 18, `benchmark_notes.md`.
- **The benchmark is provisional.** Its source and its cycle times are still pending from the IE team
  (Figures 11 to 13).

---

## 3. Backend and security

### 3.1 API

| Method and path | Purpose |
|---|---|
| `POST /runs` | Validate, create and start a run |
| `GET /runs/{id}` | Status, progress, and the result when finished |
| `GET /runs` | The caller's past runs; a guest gets `[]` |
| `DELETE /runs/{id}` | Delete a finished run (owner only) |
| `POST /validate` | Dry-run validation, plus the cycle time and minimum stations |
| `GET /health` | Liveness |

The request and response shapes are JSON Schemas in `contracts/`. The backend's Pydantic models must match
them, and tests check that the examples satisfy both.

### 3.2 Validation

All input is untrusted. The backend validates every request, even if the frontend did.

- **Rules:** unique task names, positive times, existing predecessors, no self-precedence, no cycles,
  every task time at most C, C at most the total work content, 1 to 50 tasks, production at least 1, breaks
  shorter than the working time.
- **All errors at once.** A 422 `validation_error` lists every problem, field rules and cross-field rules
  together.
- **Dot paths.** Each problem names its field: `tasks.2.time` is the third task's time. The table of paths is in
  `contracts/README.md`, "Validation error paths".
- **One source of rules.** The frontend form shows what `POST /validate` returns instead of copying the rules
  (`docs/DECISIONS.md`, "Form validation").

### 3.3 Accounts and ownership

- Every `/runs` endpoint takes an optional `Authorization: Bearer <token>` header. No header means a guest.
- The token is checked in the backend (`app/auth.py`): ES256 only, the project's public keys, expiry, issuer
  and audience. A bad or expired token gets 401. It is never treated as a guest.
- A signed-in user sees only their own runs. **Someone else's run answers 404**, the same as a missing run, so
  the ids of other users' runs are not confirmed.
- A guest run is readable by anyone with its id and cannot be deleted through the API. Old guest runs are
  deleted at server start-up (`GUEST_RUN_RETENTION_DAYS`).
- Measured on Render with a real test user: all 10 sign-in checks passed. DEPLOYMENT: "Measured numbers",
  row "Sign-in".

### 3.4 Row level security

Row level security is on for the `runs` table, with no policies (migration 0002). The public roles have no
privileges on it. So the publishable key, which the frontend uses for sign-in, cannot read or write any run.
Checked in `docs/SECURITY.md`, items 1 and 7.

### 3.5 CORS

Only the frontend origin is allowed (`ALLOWED_ORIGINS`). There is no wildcard. On Render, a disallowed origin's
preflight is refused, and no response carries `Access-Control-Allow-Origin` for it. DEPLOYMENT: "Measured
numbers", row "Disallowed origin".

### 3.6 Rate limit and the Render finding

`POST /runs` is limited per client address (10 a minute, `RATE_LIMIT_RUNS_PER_MINUTE`). The hard part was
knowing the client's address behind Render's proxy. It was measured, not assumed (DEPLOYMENT: "Client address
and the rate limit", table "What the app sees"):

- The **connection address** is one Render proxy for everyone. Using it, all clients would share one limit.
- The **last `X-Forwarded-For` entry** is also a proxy. It mixes clients.
- The **first `X-Forwarded-For` entry** can be chosen by the client. It is not safe.
- **`True-Client-IP`** is set by Render's edge. A fake value from the client is replaced.

So the setting is `CLIENT_IP_SOURCE=header:True-Client-IP`. It was verified live: a second request in the same
minute got 429, a fake header did not give a fresh limit, and a second network got its own limit. This is safe
only on Render. On another host the headers must be checked again.

### 3.7 Error format and secrets

- **Every error** has the same format: `{"error": {"code", "message", "details"}}`.
- **No stack traces.** On Render, bad input and an unknown run id gave the standard format with no stack trace.
  DEPLOYMENT: "Measured numbers", row "Bad input". An unexpected exception gives a plain 500
  `internal_error`; the traceback is only in the server log (`docs/SECURITY.md`, item 4b).
- **Secrets** are only in environment variables. `.env` is never committed. Tokens are never logged. Both were
  checked (`docs/SECURITY.md`, items 5 and 6).

### 3.8 Recommendations

The rule-based recommender is the default and the fallback. A trained model (from the AI track) is merged but
opt-in (`ULINE_RECOMMENDER=model`). If it fails to load, the rules are used, so a model failure never blocks a
result. The demo and Render use the rules (`docs/DECISIONS.md`, "Recommendation model (AI merge)").

### 3.9 The broken-pool rebuild

If a GA worker process dies, Python marks the whole worker pool as broken. Without a fix, every later run would
fail until the server restarts. The backend handles two cases (`app/services/executor.py`):

- **The pool is found broken when a run is submitted.** The backend rebuilds the pool and submits the run to the
  new pool. The run had not started, so it is not lost.
- **A worker dies during a run.** That run fails with `worker_crashed`. The pool is rebuilt once, so the next run
  works without a server restart.
- **No rebuild loop.** If the new pool also breaks before it finishes any job, it is not rebuilt again. An error
  is logged, and runs fail with `worker_crashed` until the server is restarted.
- On Render: no worker crash or pool rebuild appeared in the logs in the hour after the deploy. DEPLOYMENT:
  "After the GA worker warm-up", row "Start-up logs".

---

## 4. Deployment

### 4.1 Render

The backend runs as a Render free web service in Frankfurt, next to the Supabase database ("Deployment" in
`docs/DECISIONS.md`). The full
settings are in `docs/DEPLOYMENT.md`.

- One uvicorn process, because the cap on active runs is kept per process.
- One GA worker and at most 2 active runs, because the free instance has a small share of one CPU.
- Auto-deploy is off. Every deploy is started by hand.
- Render does not run migrations. They are run by hand before a deploy.

### 4.2 Measured numbers

All from DEPLOYMENT: "Measured numbers" and "After the GA worker warm-up".

| Measurement | Result |
|---|---|
| Warm `GET /health` | median 85 ms |
| Database read on the host | about 11 ms |
| 6-task example, warm runs | median 0.75 s end to end |
| 50-task run, default settings | 10.9 s and 16.4 s server time on two days, same result (29 stations) |

The first 50-task run (10.9 s) was about 14 times the laptop's median for this kind of instance. The free
plan's CPU is shared and varies, but both runs are well within the 60 s limit.

### 4.3 Cold start

The free service sleeps after 15 idle minutes. The first request then waits for it to start. Measured: 27.8 s,
32.4 s, and once no answer within 90 s. DEPLOYMENT: "Measured numbers", row "Cold starts".

**Mitigation:** open `/health` 1 to 2 minutes before a demo (`docs/DEMO_CHECKLIST.md`). Staying on the free
plan is a decision, not an oversight (`docs/DECISIONS.md`, "Hosting").

### 4.4 Warm-up

At start-up the server now starts one GA worker and runs a tiny job in it. The first user run no longer waits
for the worker process to start.

- 6-task example, first run after a start-up: **4.7 s before, 0.87 s after.** DEPLOYMENT: "Measured numbers",
  row "6-task example", and "After the GA worker warm-up", row "first run after the deploy".
- `/health` answers at once while the worker starts.

### 4.5 Smoke test

`scripts/smoke_test.py` checks a running backend from outside. It uses only the standard library. It checks
`/health`, `POST /validate` with a valid and an invalid input, a full run of the 6-task example compared with
the contract result, 422 for bad input and 404 for an unknown id. With `--sign-in` it also checks a signed-in
user's list and a broken token (401), and it deletes its run at the end. Every line prints PASS or FAIL.

- On Render with `--sign-in` (2026-12-09): 11 passed, 0 failed.
- Without a token, locally and on Render: 8 passed, 0 failed.

DEPLOYMENT: "Measured numbers", row "Smoke test".

---

## 5. Testing

- **Unit tests** for each GA module: placement and side labels, decoder, fitness, metrics, operators, engine.
- **Property tests** on random instances: every decoded solution passes `check_solution`, operators always
  return permutations, and the same seed gives the same result.
- **Fixed examples:** the 6-task contract example and the IE 8-task example are checked against known results.
  The 8-task straight-line vs U-line result stays under test (Figure 16, `test_straight_line.py`).
- **API and security tests:** validation errors and paths, ownership (404 for others), tokens, CORS, limits,
  the rate limit, unexpected errors, migrations, the worker warm-up and the broken-pool rebuild.
- **The GA quality guard** (`tests/test_ga_quality_guard.py`). It fails if a GA change makes the default settings
  clearly worse: at least 95% optimal on 8 to 12 tasks, and at most 0.5 stations mean gap on 50-task chains.
  The thresholds sit below the measured values on purpose, so seed noise does not trip them. **It is a guard,
  not a performance claim** (`docs/results/README.md`, "Regression guard, not a result").
- **Slow tests** (about 5 s or more) are marked `slow`. Locally, `pytest -m "not slow"` skips them.
- **End-of-sprint checks:** `ruff check .` and `pytest` for the backend, `npm run build` for the frontend, and a
  fresh clone that follows only the READMEs.
- **The smoke test** (section 4.5) checks the deployed service from outside.
- **CI** (GitHub Actions) runs `ruff check .` and the full `pytest`, including the slow tests, on Python 3.12, and
  `npm ci` and `npm run build` on Node 22. It runs on every pull request to `main` and every push to `main`,
  `Frontend` and `AI`.

Research dependencies (`ortools`, `openpyxl`) are not installed in CI. The tests that need them are skipped
there. They run where the results pack is made.

---

## 6. AI tool use

<to be written by Husam according to the university's policy>

---

## List of figures and tables

**Figures from `docs/results/README.md`, as cited above**

| Figure | Content | File | Section |
|---|---|---|---|
| 1 | GA quality, 8 to 12 tasks | `quality.md` | 2.2 |
| 2 | GA quality, 50-task chains | `quality.md` | 2.2 |
| 3 | 50-task wide and mixed: gap to LB | `quality.md` | 2.2 |
| 5 | Greedy start alone (the greedy baseline) | `quality.md` | 2.2 |
| 6 | N_min, LB and the exact optimum | `lower_bound.md` | 2.2 |
| 7 | U-line vs straight line, exact | `line.md` | 2.2 |
| 8 | U-line vs straight line, 50-task GA estimate | `line.md` | 2.2 |
| 9 | IE section 6 model agrees with `exact.py` | `agreement.md` | 2.2 |
| 10 | Capacity tolerance | `agreement.md` | 2.2 |
| 11 to 13 | Benchmark workbook | `benchmark.md` | 2.2, 2.3 |
| 14 | GA runtime, 50 tasks (machine-dependent) | `timing_machine_dependent.md` | 2.2 |
| 15 | 50-task wide and mixed against CP-SAT | `cp_sat_50.md`, `cp_sat_50_machine_dependent.md` | 2.2, 2.3 |
| 16 | IE 8-task example, straight vs U | `docs/GA_DESIGN.md` section 10 | 2.2, 5 |
| 18 | M1_n50 loose and reachability | `benchmark_notes.md` | 2.3 |

Figures 4, 17 and 19 are not cited.

**Measured tables from `docs/DEPLOYMENT.md`, as cited above**

| Table | Rows used | Section |
|---|---|---|
| "Client address and the rate limit" ("What the app sees") | all | 3.6 |
| "Measured numbers" | Cold starts, Warm `GET /health`, Database read, 6-task example, 50-task run, Bad input, Disallowed origin, Sign-in, Smoke test | 3.3, 3.5, 3.7, 4.2, 4.3, 4.4, 4.5 |
| "After the GA worker warm-up" | 6-task first run, warm runs, 50-task run, Start-up logs | 3.9, 4.2, 4.4 |

**Other sources (checks, not measured numbers):** `docs/SECURITY.md` items 1, 4b, 5, 6 and 7;
`docs/DECISIONS.md`; `contracts/README.md`.

**Tables in this report:** section 1.1 (components), section 3.1 (API), section 4.2 (deployment measurements,
copied from `docs/DEPLOYMENT.md`).
