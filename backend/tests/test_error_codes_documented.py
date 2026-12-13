"""Every error code the backend can return must be listed in contracts/README.md ("Error codes")."""

import re
from pathlib import Path

BACKEND_APP = Path(__file__).resolve().parents[1] / "app"
README = Path(__file__).resolve().parents[2] / "contracts" / "README.md"

# The places a code is written: ApiError(404, "x"), {"code": "x"}, _body("x"), SolverError("x"),
# _fail(run_id, "x"), and code = "x" if ... else "y".
PATTERNS = [
    r'ApiError\(\s*\d+\s*,\s*"(\w+)"',
    r'"code"\s*:\s*"(\w+)"',
    r'_body\(\s*"(\w+)"',
    r'SolverError\(\s*"(\w+)"',
    r'_fail\(\s*\w+\s*,\s*"(\w+)"',
    r'\bcode\s*=\s*"(\w+)"',
    r'\bcode\s*=\s*"\w+"\s+if\b[^\n]*\belse\s+"(\w+)"',
]


def backend_error_codes() -> set[str]:
    codes: set[str] = set()
    for path in BACKEND_APP.rglob("*.py"):
        if "ml" in path.relative_to(BACKEND_APP).parts:
            continue  # recommendation codes are not error codes
        text = path.read_text(encoding="utf-8")
        for pattern in PATTERNS:
            codes.update(re.findall(pattern, text))
    return codes


def test_grep_finds_the_known_codes():
    # guards the grep itself: if a refactor hides codes from it, this fails instead of passing silently
    assert {"validation_error", "not_found", "too_many_active_runs", "invalid_token",
            "server_restarted", "internal_error", "invalid_solution"} <= backend_error_codes()


def test_every_backend_error_code_is_in_the_readme():
    documented = set(re.findall(r"^\| `(\w+)` \|", README.read_text(encoding="utf-8"), flags=re.M))
    missing = sorted(backend_error_codes() - documented)
    assert not missing, f"error codes missing from contracts/README.md: {missing}"
