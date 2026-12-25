"""Smoke test against a running backend (task A.5.6). Standard library only. From backend/:

    python scripts/smoke_test.py http://127.0.0.1:8000
    python scripts/smoke_test.py https://uline-balancer-api.onrender.com --token-env ULINE_TEST_TOKEN
    python scripts/smoke_test.py https://uline-balancer-api.onrender.com --sign-in

Checks: GET /health; POST /validate with a valid and an invalid input; POST /runs with the 6-task contract
example, polled until it finishes and compared with contracts/examples/six_task_result.json (ignoring
ga.runtime_seconds, ga.seed, ga.settings.seed and the what-if recommendations, which depend on the server's
speed: only their presence is checked); 422 for bad input; 404 for an unknown run id.
With --token-env NAME, the Supabase access token is read from that environment variable (never printed): the
run is created as that user, GET /runs must answer 200 and list it, a broken token must get 401, and the run is
deleted at the end. With --sign-in, the script asks for SUPABASE_URL, the publishable key, the email and the
password (key and password hidden), signs in through Supabase's password endpoint and runs the same checks with
that token. The token, the key and the password are never printed.
Without a token the run is a guest run, which the API cannot delete: its id is listed.

Prints a PASS/FAIL table and exits with 1 if any check fails.
"""

from __future__ import annotations

import argparse
import getpass
import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

EXAMPLES = Path(__file__).resolve().parents[2] / "contracts" / "examples"
TIMEOUT_S = 120  # covers a cold start on Render's free plan (up to about 90 s measured)
RUN_DEADLINE_S = 90
IGNORED_GA_FIELDS = ("runtime_seconds", "seed")
# app/services/whatif.py: a slow server may not finish every check in WHATIF_BUDGET_SECONDS.
WHAT_IF_CODES = {"WHATIF_TABLE", "SPLIT_TASK", "MOVE_TASK", "EXTRA_OPERATORS_EXPLAINED",
                 "BREAK_TIME", "TARGET_OPERATORS", "MAX_PRODUCTION", "RERUN_STRONGER"}
LIMITED_TEXT = "The time limit was reached"


class Api:
    def __init__(self, base: str, token: str | None) -> None:
        self.base = base.rstrip("/")
        self.token = token

    def call(self, method: str, path: str, body: object = None, auth: str | None = "own") -> tuple[int, object]:
        """auth: "own" sends the token if there is one, None sends none, any other string is sent as the token."""
        headers = {"Content-Type": "application/json", "User-Agent": "uline-smoke-test/1.0"}
        token = self.token if auth == "own" else auth
        if token:
            headers["Authorization"] = f"Bearer {token}"
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
                raw = response.read()
                return response.status, json.loads(raw) if raw else None
        except urllib.error.HTTPError as exc:
            raw = exc.read()
            try:
                return exc.code, json.loads(raw) if raw else None
            except ValueError:
                return exc.code, None
        except (urllib.error.URLError, OSError, ValueError) as exc:  # no answer, timeout or not JSON: status 0
            return 0, {"no_answer": str(getattr(exc, "reason", exc))}


def sign_in(supabase_url: str, publishable_key: str, email: str, password: str) -> tuple[str | None, str]:
    """Supabase password sign-in. Returns (access token, "") or (None, a safe reason without any secret)."""
    url = supabase_url.strip().rstrip("/") + "/auth/v1/token?grant_type=password"
    headers = {"apikey": publishable_key.strip(), "Content-Type": "application/json",
               "User-Agent": "uline-smoke-test/1.0"}
    data = json.dumps({"email": email.strip(), "password": password}).encode()
    request = urllib.request.Request(url, data=data, method="POST", headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
            body = json.loads(response.read() or b"null")
    except urllib.error.HTTPError as exc:
        try:
            body = json.loads(exc.read() or b"null")
        except ValueError:
            body = None
        # Supabase answers with error_code/msg (new) or error/error_description (old); neither holds a secret.
        reason = body.get("error_code") or body.get("error") if isinstance(body, dict) else None
        message = body.get("msg") or body.get("error_description") if isinstance(body, dict) else None
        return None, f"HTTP {exc.code}" + (f", {reason}" if reason else "") + (f": {message}" if message else "")
    except (urllib.error.URLError, OSError, ValueError) as exc:
        return None, f"no answer ({type(exc).__name__})"
    token = body.get("access_token") if isinstance(body, dict) else None
    return (token, "") if isinstance(token, str) and token else (None, "the answer has no access_token")


def _ask_and_sign_in() -> str | None:
    supabase_url = input("SUPABASE_URL (https://<project-ref>.supabase.co): ")
    publishable_key = getpass.getpass("Publishable key (hidden): ")
    email = input("Email: ")
    password = getpass.getpass("Password (hidden): ")
    if not all(value.strip() for value in (supabase_url, publishable_key, email, password)):
        print("sign-in: every value is required", file=sys.stderr)
        return None
    token, reason = sign_in(supabase_url, publishable_key, email, password)
    if token is None:
        print(f"sign-in failed: {reason}", file=sys.stderr)
    else:
        print("signed in (token not shown)")
    return token


def _code(body: object) -> str | None:
    """The error code of a standard error body, else None."""
    if isinstance(body, dict) and isinstance(body.get("error"), dict):
        return body["error"].get("code")
    return None


def _comparable(result: dict) -> dict:
    ga = {k: v for k, v in result["ga"].items() if k not in IGNORED_GA_FIELDS}
    ga["settings"] = {k: v for k, v in ga.get("settings", {}).items() if k != "seed"}
    fixed = [rec for rec in result["recommendations"] if rec["code"] not in WHAT_IF_CODES]
    return {**result, "ga": ga, "recommendations": fixed}


def _what_if_present(result: dict) -> tuple[bool, str]:
    """A WHATIF_TABLE recommendation, or a text that says the checks were limited; and the detail to print."""
    recs = result["recommendations"]
    limited = any(LIMITED_TEXT in rec["message"] for rec in recs)
    found = any(rec["code"] == "WHATIF_TABLE" for rec in recs)
    detail = ("WHATIF_TABLE found" if found else "no WHATIF_TABLE") + (", limited by the time budget" if limited else "")
    return found or limited, detail


def _first_difference(actual: object, expected: object, path: str = "result") -> str:
    if isinstance(actual, dict) and isinstance(expected, dict):
        for key in sorted(set(actual) | set(expected)):
            if key not in actual or key not in expected:
                return f"{path}.{key} missing on one side"
            found = _first_difference(actual[key], expected[key], f"{path}.{key}")
            if found:
                return found
        return ""
    if isinstance(actual, list) and isinstance(expected, list):
        if len(actual) != len(expected):
            return f"{path}: {len(actual)} items, expected {len(expected)}"
        for i, (a, e) in enumerate(zip(actual, expected, strict=True)):
            found = _first_difference(a, e, f"{path}[{i}]")
            if found:
                return found
        return ""
    return "" if actual == expected else f"{path}: {actual!r}, expected {expected!r}"


def run_checks(api: Api) -> tuple[list[tuple[str, bool, str]], list[str]]:
    results: list[tuple[str, bool, str]] = []
    leftover_guest_runs: list[str] = []

    def check(name: str, ok: bool, detail: str = "") -> bool:
        results.append((name, ok, detail))
        return ok

    six_input = json.loads((EXAMPLES / "six_task_input.json").read_text(encoding="utf-8"))
    six_result = json.loads((EXAMPLES / "six_task_result.json").read_text(encoding="utf-8"))

    started = time.perf_counter()
    status, body = api.call("GET", "/health")
    check("GET /health", status == 200 and body == {"status": "ok"},
          f"{status} in {time.perf_counter() - started:.2f} s" + (f" ({body['no_answer']})" if status == 0 else ""))

    status, body = api.call("POST", "/validate", six_input)
    instance = body.get("instance", {}) if isinstance(body, dict) else {}
    check("POST /validate, valid input", status == 200 and isinstance(body, dict) and body.get("valid") is True
          and instance.get("cycle_time") == 8 and instance.get("min_stations") == 3,
          f"{status}, cycle time {instance.get('cycle_time')}, minimum stations {instance.get('min_stations')}")

    invalid = {"tasks": [{"name": "A", "time": 2}, {"name": "A", "time": -1, "predecessors": ["Z"]}],
               "working_time_per_day": 8, "break_time_per_day": 8, "production_per_day": 1}
    status, body = api.call("POST", "/validate", invalid)
    fields = sorted(d["field"] for d in body["error"]["details"]) if _code(body) == "validation_error" else []
    expected_fields = ["break_time_per_day", "tasks.1.name", "tasks.1.predecessors.0", "tasks.1.time"]
    check("POST /validate, invalid input (all errors)", status == 422 and fields == expected_fields,
          f"{status}, fields {fields}")

    status, body = api.call("POST", "/runs", {})
    check("POST /runs, bad input", status == 422 and _code(body) == "validation_error", str(status))

    status, body = api.call("GET", f"/runs/{uuid.uuid4()}")
    check("GET /runs/{unknown id}", status == 404 and _code(body) == "not_found", str(status))

    started = time.perf_counter()
    status, body = api.call("POST", "/runs", six_input)
    run_id = body.get("run_id") if status == 202 and isinstance(body, dict) else None
    if check("POST /runs, 6-task example", run_id is not None, f"{status}, run {run_id}"):
        run: dict = {}
        while time.perf_counter() - started < RUN_DEADLINE_S:
            _, polled = api.call("GET", f"/runs/{run_id}")
            run = polled if isinstance(polled, dict) else {}
            if run.get("status") in ("succeeded", "failed"):
                break
            time.sleep(0.5)
        elapsed = time.perf_counter() - started
        succeeded = run.get("status") == "succeeded"
        check("Run finishes and succeeds", succeeded, f"{run.get('status')} after {elapsed:.2f} s, error {run.get('error')}")
        if succeeded:
            difference = _first_difference(_comparable(run["result"]), _comparable(six_result))
            check("Result equals six_task_result.json (what-if advice aside)", not difference, difference or "identical")
            check("What-if recommendations are there", *_what_if_present(run["result"]))

    if api.token:
        status, body = api.call("GET", "/runs")
        listed = isinstance(body, list) and any(item.get("run_id") == run_id for item in body)
        check("GET /runs with the token (own list)", status == 200 and (run_id is None or listed),
              f"{status}, {len(body) if isinstance(body, list) else 0} runs, this run listed: {listed}")
        status, body = api.call("GET", "/runs", auth=api.token[:-4] + "xxxx")
        check("GET /runs with a broken token", status == 401 and _code(body) == "invalid_token", str(status))
        if run_id:
            status, _ = api.call("DELETE", f"/runs/{run_id}")
            gone, _ = api.call("GET", f"/runs/{run_id}")
            check("DELETE own run", status == 204 and gone == 404, f"{status}, then GET {gone}")
    elif run_id:
        leftover_guest_runs.append(run_id)
    return results, leftover_guest_runs


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("base_url", help="for example http://127.0.0.1:8000")
    how = parser.add_mutually_exclusive_group()
    how.add_argument("--token-env", metavar="NAME", help="environment variable holding a Supabase access token")
    how.add_argument("--sign-in", action="store_true",
                     help="ask for the Supabase URL, publishable key, email and password, and sign in")
    args = parser.parse_args()

    token = None
    if args.sign_in:
        token = _ask_and_sign_in()
        if not token:
            return 2
    elif args.token_env:
        token = os.environ.get(args.token_env)
        if not token:
            print(f"environment variable {args.token_env} is not set or empty", file=sys.stderr)
            return 2

    results, leftovers = run_checks(Api(args.base_url, token))
    width = max(len(name) for name, _, _ in results)
    print(f"Smoke test: {args.base_url} ({'with' if token else 'without'} a sign-in token)\n")
    print(f"| {'Check':<{width}} | Result | Detail")
    print(f"|{'-' * (width + 2)}|--------|-------")
    for name, ok, detail in results:
        print(f"| {name:<{width}} | {'PASS' if ok else 'FAIL':<6} | {detail}")
    failed = sum(not ok for _, ok, _ in results)
    print(f"\n{len(results) - failed} passed, {failed} failed")
    if leftovers:
        print("Guest runs the API cannot delete (remove them in the database): " + ", ".join(leftovers))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
