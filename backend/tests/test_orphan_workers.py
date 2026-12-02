"""A GA worker exits on its own when its server process is hard-killed (services/executor.py).

Starts a real server with RUN_EXECUTOR=process, runs one job so a worker exists, kills only the server
process and checks that the worker is gone within 5 seconds. Takes about 10 s.
"""

import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
INPUT = BACKEND.parent / "contracts" / "examples" / "six_task_input.json"


def _processes() -> list[tuple[int, int, str]]:
    """(pid, parent pid, command line) of every process, without a new dependency."""
    if sys.platform == "win32":
        script = ("Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CommandLine"
                  " | ConvertTo-Json -Compress")
        out = subprocess.run(["powershell", "-NoProfile", "-Command", script],
                             capture_output=True, text=True, check=True).stdout
        return [(p["ProcessId"], p["ParentProcessId"], p["CommandLine"] or "") for p in json.loads(out)]
    out = subprocess.run(["ps", "-axww", "-o", "pid=,ppid=,command="], capture_output=True, text=True, check=True).stdout
    rows = []
    for line in out.splitlines():
        pid, ppid, *cmd = line.split(None, 2)
        rows.append((int(pid), int(ppid), cmd[0] if cmd else ""))
    return rows


def _workers_of(root: int) -> tuple[set[int], set[int]]:
    """GA workers below `root` (the started process, which may be a venv launcher on Windows) and their
    parents (the real server process)."""
    procs = _processes()
    tree, changed = {root}, True
    while changed:
        changed = False
        for pid, ppid, _ in procs:
            if ppid in tree and pid not in tree:
                tree.add(pid)
                changed = True
    workers = {(pid, ppid) for pid, ppid, cmd in procs
               if pid in tree and "spawn_main" in cmd and "resource_tracker" not in cmd}
    return {w for w, _ in workers}, {p for _, p in workers}


def _request(port: int, method: str, path: str, body: bytes | None = None) -> dict:
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=body, method=method,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read())


def _wait(condition, timeout: float, step: float = 0.2):  # noqa: ANN001, ANN202
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        value = condition()
        if value:
            return value
        time.sleep(step)
    return condition()


def _hard_kill(pid: int) -> None:
    # On Windows, os.kill with any signal calls TerminateProcess: no cleanup runs, like a crash.
    os.kill(pid, signal.SIGTERM if sys.platform == "win32" else signal.SIGKILL)


@pytest.mark.slow
@pytest.mark.skipif(sys.platform != "win32" and shutil.which("ps") is None, reason="needs ps to list processes")
def test_worker_exits_when_server_is_killed():
    tmp = tempfile.mkdtemp()
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    env = os.environ | {"DATABASE_URL": f"sqlite:///{tmp}/orphan.db", "RUN_EXECUTOR": "process",
                        "MAX_WORKER_PROCESSES": "1", "SUPABASE_URL": ""}
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=BACKEND, env=env,
                   check=True, capture_output=True)
    server = subprocess.Popen([sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(port)],
                              cwd=BACKEND, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    workers: set[int] = set()
    try:
        assert _wait(lambda: _try_health(port), 30), "server did not start"
        run_id = _request(port, "POST", "/runs", INPUT.read_bytes())["run_id"]
        status = _wait(lambda: _request(port, "GET", f"/runs/{run_id}")["status"] in ("succeeded", "failed"), 30)
        assert status, "the run did not finish"
        workers, servers = _workers_of(server.pid)
        assert workers, "no GA worker process found"

        for pid in servers:
            _hard_kill(pid)
        killed_at = time.monotonic()
        while workers & {pid for pid, _, _ in _processes()} and time.monotonic() - killed_at < 10:
            time.sleep(0.2)
        elapsed = time.monotonic() - killed_at
        assert elapsed <= 5.0, f"worker still alive {elapsed:.1f} s after the server was killed"
    finally:
        server.kill()
        server.wait(timeout=10)
        alive = {pid for pid, _, _ in _processes()}
        for pid in workers & alive:  # never leave a stray process behind, even when the test fails
            _hard_kill(pid)


def _try_health(port: int) -> bool:
    try:
        _request(port, "GET", "/health")
        return True
    except OSError:
        return False
