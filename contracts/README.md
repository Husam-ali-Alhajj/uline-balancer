# Contracts

The agreement between the backend, the frontend and the ML module.

| File | What it describes |
|---|---|
| `problem_input.schema.json` | body of `POST /runs` and `POST /validate` |
| `run_result.schema.json` | the `result` of a succeeded run |
| `run_status.schema.json` | response of `GET /runs/{id}`; its `input` is the saved request (`problem_input.schema.json`, defaults filled in), returned for every status and not re-checked against today's limits |
| `examples/six_task_input.json` | worked example input (6 tasks, cycle time 8) |
| `examples/six_task_result.json` | the matching result (3 stations, efficiency 95.8%) |
| `examples/six_task_run_status_succeeded.json` | a full `GET /runs/{id}` response |
| `examples/run_list.json` | a `GET /runs` response (4 of a real list, titles replaced): the caller's runs, newest first, at most 50, no paging or total; each `{run_id, title, status, created_at, task_count, num_stations, efficiency}`, with `num_stations` and `efficiency` null unless `succeeded` (backend `RunSummary` in `app/schemas/run.py`); a guest gets `[]` |
| `examples/eight_task_input.json` | IE formulas document example, section 8 (8 tasks, cycle time 10; expected 4 stations, efficiency 97.5%) |

**Do not edit these files on your own.** Only the integration engineer changes contracts, together with the Pydantic models
(`backend/app/schemas/`), the example files and the frontend mocks (`frontend/src/mocks/`), in one reviewed pull request.

Cross-field validation rules that JSON Schema cannot express are listed in `MASTER.md` section 4 and implemented in
`backend/app/schemas/problem.py`. Workers and the max task count are provisional; fitness is decided (D7). See `docs/DECISIONS.md`.

## Validation error paths

`POST /validate` and `POST /runs` validate the same way and return the same 422 `validation_error`. `details` lists
**every** problem at once, the field rules and the cross-field rules together, one entry per problem:
`{"field": "<path>", "message": "<text>"}`.

The path uses **dots**, with list positions counted from 0: `tasks.2.time` is the time of the third task, and
`tasks.3.predecessors.0` is the first predecessor of the fourth task. `{i}` is a task's position and `{j}` a
predecessor's position. A missing required field gives its path with the message `Field required`, and an unknown
field gives its own path (for example `tasks.0.color`) with `Extra inputs are not permitted`.

| Path | Kind | Example message |
|---|---|---|
| `""` (empty) | field | `Input should be a valid dictionary or object to extract fields from` (the body is not an object) |
| `title` | field | `String should have at most 100 characters` |
| `tasks` | field | `List should have at least 1 item after validation, not 0` / `List should have at most 50 items after validation, not 51` |
| `tasks` | cross-field | `precedence graph contains a cycle involving: D, E` |
| `tasks.{i}` | field | `Input should be a valid dictionary or object to extract fields from` |
| `tasks.{i}.name` | field | `String should have at least 1 character` / `String should have at most 40 characters` |
| `tasks.{i}.name` | cross-field | `duplicate task names: A` (on every repeat after the first) |
| `tasks.{i}.time` | field | `Input should be greater than 0` |
| `tasks.{i}.time` | cross-field | `task 'B' (9 min) is longer than the cycle time (8 min)` |
| `tasks.{i}.predecessors` | field | `Input should be a valid list` / `predecessors must not contain duplicates` |
| `tasks.{i}.predecessors.{j}` | field | `Input should be a valid string` |
| `tasks.{i}.predecessors.{j}` | cross-field | `task 'C' has unknown predecessor 'Z'` / `task 'A' cannot be its own predecessor` |
| `working_time_per_day` | field | `Input should be greater than 0` |
| `break_time_per_day` | field | `Input should be greater than or equal to 0` |
| `break_time_per_day` | cross-field | `break and down time must be smaller than the working time per day` |
| `production_per_day` | field | `Input should be greater than or equal to 1` |
| `production_per_day` | cross-field | `the cycle time (48 min) is longer than the total work content (2 min); increase the production per day` |
| `workers` | field | `Input should be greater than or equal to 1` |
| `ga_settings` | field | `Input should be a valid dictionary or object to extract fields from` |
| `ga_settings.population_size` | field | `Input should be greater than or equal to 10` |
| `ga_settings.max_generations` | field | `Input should be greater than or equal to 10` |
| `ga_settings.crossover_rate`, `ga_settings.mutation_rate` | field | `Input should be less than or equal to 1` |
| `ga_settings.elitism_count` | field | `Input should be less than or equal to 20` |
| `ga_settings.elitism_count` | cross-field | `must be smaller than population_size (10)` |
| `ga_settings.tournament_size` | field | `Input should be greater than or equal to 2` |
| `ga_settings.tournament_size` | cross-field | `must not be larger than population_size (10)` |
| `ga_settings.stagnation_limit` | field | `Input should be greater than or equal to 1` |
| `ga_settings.seed` | field | `Input should be greater than or equal to 0` |

The field messages come from Pydantic and can change with its version: show them, but do not match on their
text. Match on the path. A cross-field rule that needs a field which is itself invalid is skipped, because that
field already has an error. One known side effect: when a task's name is invalid, a task that lists it as a
predecessor also gets `unknown predecessor`.

## Authentication (designed in A.2.8, built in A.2.9)

See `docs/DECISIONS.md`, "User accounts design", and `backend/app/auth.py`. The JSON schemas do not change.

- Every `/runs` endpoint accepts an optional `Authorization: Bearer <Supabase access token>` header. No header: a guest.
- `GET /runs` lists only the caller's runs; a guest gets `[]`.
- `GET /runs/{id}` and `DELETE /runs/{id}` on another user's run: 404 `not_found`. Guests cannot delete runs.
- New errors, in the standard format `{"error": {"code", "message", "details": []}}`:
  - 401 `expired_token`: the token has expired; refresh it and retry.
  - 401 `invalid_token`: any other failed check (signature, unknown key, issuer, audience, malformed).
  - 503 `auth_unavailable`: the backend could not fetch Supabase's public keys, so it could not check the
    token. Retry later. Requests without a token are not affected.
- A rejected token is never treated as a guest: the request fails and nothing is created.
- `ga.settings` in a saved result is returned as it was saved; it is not re-checked against today's
  `ga_settings` limits, which apply to new requests only.

## Sign-in endpoints

The frontend signs in through our API and never calls Supabase (`docs/FRONTEND_AUTH.md`). The backend calls
Supabase Auth with the publishable key (`backend/app/services/supabase_auth.py`). A session is
`{"access_token", "refresh_token", "expires_in", "user": {"id", "email"}}`, with only these fields.

| Method and path | Body | Success | Errors |
|---|---|---|---|
| `GET /auth/config` | none | 200 `{"enabled": true}`; false when `SUPABASE_URL` or `SUPABASE_PUBLISHABLE_KEY` is not set | none |
| `POST /auth/sign-in` | `{"email", "password"}`: email up to 254 characters, password 1 to 128 | 200 session | 401 `invalid_credentials`, 422 `validation_error`, 429 `rate_limited` (our limit per IP, `AUTH_RATE_LIMIT_PER_MINUTE`, with `Retry-After`; or Supabase's), 503 `auth_unavailable`, 503 `sign_in_disabled` |
| `POST /auth/refresh` | `{"refresh_token"}` | 200 session (a new refresh token: keep it) | 401 `invalid_token` (refresh token rejected), 429 `rate_limited`, 503 `auth_unavailable`, 503 `sign_in_disabled` |
| `POST /auth/sign-out` | none; `Authorization: Bearer <access token>` | 204 always; Supabase errors are ignored | none |

## Error codes

Every API error uses the standard format `{"error": {"code", "message", "details": []}}`.
`tests/test_error_codes_documented.py` fails if the backend uses a code that is missing here.

| Code | HTTP status | Meaning |
|---|---|---|
| `validation_error` | 422 | The input is not valid; `details` lists each field and why |
| `payload_too_large` | 413 | The request body is larger than `MAX_BODY_BYTES` |
| `not_found` | 404 | No such run or path, or the run belongs to another user |
| `run_in_progress` | 409 | A queued or running run cannot be deleted |
| `too_many_active_runs` | 429 | `MAX_ACTIVE_RUNS` runs are already in progress; try again shortly |
| `rate_limited` | 429 | This IP started more than `RATE_LIMIT_RUNS_PER_MINUTE` runs, or tried more than `AUTH_RATE_LIMIT_PER_MINUTE` sign-ins, in the last 60 s (the `Retry-After` header gives the seconds to wait); or Supabase Auth refused a sign-in or refresh as too frequent |
| `invalid_token` | 401 | The sign-in token failed a check (signature, key, issuer, audience, malformed, sign-in not configured), or `POST /auth/refresh` was given a refresh token Supabase rejected |
| `expired_token` | 401 | The sign-in token has expired; refresh it and retry |
| `auth_unavailable` | 503 | The backend could not fetch Supabase's public keys to check the token, or could not reach Supabase Auth for a sign-in or refresh; retry later |
| `invalid_credentials` | 401 | `POST /auth/sign-in`: wrong email or password |
| `sign_in_disabled` | 503 | `POST /auth/sign-in` or `/auth/refresh` while sign-in is off on this server (`GET /auth/config` says `enabled: false`) |
| `internal_error` | 500 | An unexpected server error; the response has no details (they are logged on the server only) |
| `http_error` | other 4xx/5xx | Any other HTTP error from the framework (for example 405 method not allowed) |

**Run error codes.** These are not HTTP errors: `GET /runs/{id}` answers 200 with `status: "failed"` and
`error: {"code", "message"}`.

| Code | Meaning |
|---|---|
| `server_restarted` | The server restarted while the run was queued or running |
| `internal_error` | The run failed unexpectedly |
| `invalid_solution` | The solver's result failed the independent feasibility check, so it was not returned |
| `worker_crashed` | The GA worker process stopped unexpectedly (for example killed, or out of memory) while the run was queued or running. The server starts a new worker, so starting the run again works |
