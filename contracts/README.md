# Contracts

The agreement between the backend, the frontend and the ML module.

| File | What it describes |
|---|---|
| `problem_input.schema.json` | body of `POST /runs` and `POST /validate` |
| `run_result.schema.json` | the `result` of a succeeded run |
| `run_status.schema.json` | response of `GET /runs/{id}` |
| `examples/six_task_input.json` | worked example input (6 tasks, cycle time 8) |
| `examples/six_task_result.json` | the matching result (3 stations, efficiency 95.8%) |
| `examples/six_task_run_status_succeeded.json` | a full `GET /runs/{id}` response |
| `examples/eight_task_input.json` | IE formulas document example, section 8 (8 tasks, cycle time 10; expected 4 stations, efficiency 97.5%) |

**Do not edit these files on your own.** Only the integration engineer changes contracts, together with the Pydantic models
(`backend/app/schemas/`), the example files and the frontend mocks (`frontend/src/mocks/`), in one reviewed pull request.

Cross-field validation rules that JSON Schema cannot express are listed in `MASTER.md` section 4 and implemented in
`backend/app/schemas/problem.py`. Workers and the max task count are provisional; fitness is decided (D7). See `docs/DECISIONS.md`.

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
| `rate_limited` | 429 | This IP started more than `RATE_LIMIT_RUNS_PER_MINUTE` runs in the last 60 s; the `Retry-After` header gives the seconds to wait |
| `invalid_token` | 401 | The sign-in token failed a check (signature, key, issuer, audience, malformed, sign-in not configured) |
| `expired_token` | 401 | The sign-in token has expired; refresh it and retry |
| `auth_unavailable` | 503 | The backend could not fetch Supabase's public keys to check the token; retry later |
| `internal_error` | 500 | An unexpected server error; the response has no details (they are logged on the server only) |
| `http_error` | other 4xx/5xx | Any other HTTP error from the framework (for example 405 method not allowed) |

**Run error codes.** These are not HTTP errors: `GET /runs/{id}` answers 200 with `status: "failed"` and
`error: {"code", "message"}`.

| Code | Meaning |
|---|---|
| `server_restarted` | The server restarted while the run was queued or running |
| `internal_error` | The run failed unexpectedly |
| `invalid_solution` | The solver's result failed the independent feasibility check, so it was not returned |
