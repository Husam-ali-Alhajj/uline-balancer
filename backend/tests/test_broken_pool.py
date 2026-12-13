"""A dead GA worker process breaks the pool; the server replaces it once and the next run works (task A.5.4).

The first tests use fake pools (fast). The last two start a real server with RUN_EXECUTOR=process: one hard-kills
the worker after a run, the other uses a warm-up that crashes its worker. Both are marked slow (about 10 s each).
"""

import logging
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
from concurrent.futures import Future
from concurrent.futures.process import BrokenProcessPool

import pytest
from helpers import load_example
from test_orphan_workers import (
    BACKEND,
    INPUT,
    _hard_kill,
    _processes,
    _request,
    _try_health,
    _wait,
    _workers_of,
)

from app.db.session import SessionLocal
from app.schemas.problem import ProblemInput
from app.services import executor as worker_pool
from app.services import run_service


class _FakePool:
    """submit() raises BrokenProcessPool when broken; otherwise returns a future the test finishes."""

    def __init__(self, broken: bool = False) -> None:
        self.broken = broken
        self.futures: list[Future] = []
        self.shut_down = False

    def submit(self, fn, *args):  # noqa: ANN001, ANN002
        if self.broken:
            raise BrokenProcessPool("a worker died")
        future = Future()
        self.futures.append(future)
        return future

    def shutdown(self, wait: bool = True) -> None:
        self.shut_down = True


@pytest.fixture
def pools(monkeypatch):
    """The current pool is pools[0]; each rebuild appends the next one from `queue`."""
    created: list[_FakePool] = [_FakePool()]
    queue: list[_FakePool] = []
    monkeypatch.setattr(worker_pool, "_executor", created[0])
    monkeypatch.setattr(worker_pool, "_unproven", False)
    monkeypatch.setattr(worker_pool, "_given_up", False)

    def new_executor():
        pool = queue.pop(0) if queue else _FakePool()
        created.append(pool)
        return pool

    monkeypatch.setattr(worker_pool, "_new_executor", new_executor)
    yield created, queue
    # the fake futures never finish: fail the runs left queued, or they count against MAX_ACTIVE_RUNS later
    run_service.mark_stale_runs_failed()


def _wait_for(condition, timeout: float = 2.0) -> bool:  # noqa: ANN001
    end = time.monotonic() + timeout
    while not condition() and time.monotonic() < end:
        time.sleep(0.01)
    return condition()


def _new_run() -> str:
    with SessionLocal() as session:
        run = run_service.create_run(session, ProblemInput.model_validate(load_example("six_task_input.json")))
        return str(run.id)


def _run(run_id: str):
    with SessionLocal() as session:
        return run_service.get_run(session, run_id)


def test_pool_broken_at_submit_is_replaced_and_the_run_resubmitted(client, pools, caplog):
    created, _ = pools
    created[0].broken = True
    run_id = _new_run()
    with caplog.at_level(logging.WARNING, logger=worker_pool.logger.name):
        run_service.start_run(run_id)
    assert len(created) == 2
    assert _wait_for(lambda: created[0].shut_down)  # closed on a separate thread
    assert len(created[1].futures) == 1  # the run went to the new pool
    assert _run(run_id).status == "queued"  # not failed: it never started
    assert "starting a new one" in caplog.text


def test_worker_dying_during_a_run_marks_it_worker_crashed(client, pools):
    created, _ = pools
    run_id = _new_run()
    run_service.start_run(run_id)
    created[0].futures[0].set_exception(BrokenProcessPool("a worker died"))
    run = _run(run_id)
    assert run.status == "failed"
    assert run.error["code"] == "worker_crashed"
    assert run.finished_at is not None
    assert len(created) == 2  # replaced once

    next_id = _new_run()
    run_service.start_run(next_id)
    assert len(created[1].futures) == 1  # the next run uses the new pool


def test_new_pool_that_breaks_before_any_job_is_not_rebuilt_again(client, pools, caplog):
    created, queue = pools
    queue.append(_FakePool(broken=True))  # the replacement is broken from the start
    first = _new_run()
    run_service.start_run(first)
    created[0].futures[0].set_exception(BrokenProcessPool("a worker died"))
    assert len(created) == 2

    second = _new_run()
    with caplog.at_level(logging.ERROR, logger=worker_pool.logger.name):
        run_service.start_run(second)
        run_service.start_run(_new_run())  # given up: no further rebuild
    assert len(created) == 2
    assert _run(second).status == "failed" and _run(second).error["code"] == "worker_crashed"
    assert caplog.text.count("not rebuilding it again") == 1


def test_pool_that_finished_a_job_may_be_rebuilt_after_a_later_crash(client, pools):
    created, _ = pools
    run_service.start_run(_new_run())
    created[0].futures[0].set_exception(BrokenProcessPool("a worker died"))  # rebuild 1
    run_service.start_run(_new_run())
    created[1].futures[0].set_result(None)  # the new pool works
    run_service.start_run(_new_run())
    created[1].futures[1].set_exception(BrokenProcessPool("a worker died"))  # rebuild 2 is allowed
    assert len(created) == 3


def test_concurrent_crash_reports_rebuild_once(client, pools):
    created, _ = pools
    runs = [_new_run() for _ in range(2)]
    for run_id in runs:
        run_service.start_run(run_id)
    for future in created[0].futures:  # the pool fails every pending future at once
        future.set_exception(BrokenProcessPool("a worker died"))
    assert len(created) == 2
    assert all(_run(r).error["code"] == "worker_crashed" for r in runs)


# --- real server, RUN_EXECUTOR=process ---

NEEDS_PS = pytest.mark.skipif(sys.platform != "win32" and shutil.which("ps") is None,
                              reason="needs ps to list processes")  # as in test_orphan_workers.py


def _start_server(command: list[str]) -> tuple[subprocess.Popen, int]:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    tmp = tempfile.mkdtemp()
    env = os.environ | {"DATABASE_URL": f"sqlite:///{tmp}/broken.db", "RUN_EXECUTOR": "process",
                        "MAX_WORKER_PROCESSES": "1", "SUPABASE_URL": "", "RATE_LIMIT_RUNS_PER_MINUTE": "0"}
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=BACKEND, env=env,
                   check=True, capture_output=True)
    server = subprocess.Popen(command + [str(port)], cwd=BACKEND, env=env,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return server, port


def _run_to_end(port: int) -> dict:
    run_id = _request(port, "POST", "/runs", INPUT.read_bytes())["run_id"]
    done = _wait(lambda: _request(port, "GET", f"/runs/{run_id}")["status"] in ("succeeded", "failed"), 30)
    assert done, "the run did not finish"
    return _request(port, "GET", f"/runs/{run_id}")


def _stop(server: subprocess.Popen) -> None:
    workers, _ = _workers_of(server.pid)
    server.kill()
    server.wait(timeout=10)
    alive = {pid for pid, _, _ in _processes()}
    for pid in workers & alive:  # never leave a stray process behind, even when the test fails
        _hard_kill(pid)


@pytest.mark.slow
@NEEDS_PS
def test_killed_worker_is_replaced_and_the_next_run_succeeds():
    server, port = _start_server([sys.executable, "-m", "uvicorn", "app.main:app", "--port"])
    try:
        assert _wait(lambda: _try_health(port), 30), "server did not start"
        assert _run_to_end(port)["status"] == "succeeded"
        workers, _ = _wait(lambda: _workers_of(server.pid) if _workers_of(server.pid)[0] else None, 10)
        for pid in workers:
            _hard_kill(pid)
        assert _wait(lambda: not workers & {pid for pid, _, _ in _processes()}, 10), "worker still alive"
        time.sleep(1.0)  # the pool notices the dead process
        status = _run_to_end(port)
        assert status["status"] == "succeeded", status["error"]
        assert _try_health(port)
    finally:
        _stop(server)


@pytest.mark.slow
@NEEDS_PS
def test_crashing_warm_up_still_serves_health_and_the_first_run():
    server, port = _start_server([sys.executable, "tests/crash_warm_up_server.py"])
    try:
        assert _wait(lambda: _try_health(port), 30), "server did not start"
        time.sleep(2.0)  # the warm-up worker has crashed and the pool has been replaced
        assert _try_health(port)
        status = _run_to_end(port)
        assert status["status"] == "succeeded", status["error"]
    finally:
        _stop(server)


class _LockingPool(_FakePool):
    """Like ProcessPoolExecutor: terminate_broken fails the futures while holding the shutdown lock, and
    shutdown() takes the same lock."""

    def __init__(self) -> None:
        super().__init__()
        self.shutdown_lock = threading.Lock()

    def shutdown(self, wait: bool = True) -> None:
        with self.shutdown_lock:
            self.shut_down = True

    def terminate_broken(self) -> None:
        with self.shutdown_lock:
            for future in self.futures:
                future.set_exception(BrokenProcessPool("a worker died"))


def test_crash_callback_inside_the_pools_shutdown_lock_does_not_deadlock(client, pools, monkeypatch):
    locking = _LockingPool()
    created, _ = pools
    created[0] = locking
    monkeypatch.setattr(worker_pool, "_executor", locking)
    run_id = _new_run()
    run_service.start_run(run_id)

    manager = threading.Thread(target=locking.terminate_broken, daemon=True)  # the pool's manager thread
    manager.start()
    manager.join(timeout=5)
    assert not manager.is_alive(), "deadlock: the crash callback waited for the pool's shutdown lock"
    assert _run(run_id).error["code"] == "worker_crashed"
    assert _wait_for(lambda: locking.shut_down)
    run_service.start_run(_new_run())  # get_executor() is not blocked
    assert len(created[1].futures) == 1
