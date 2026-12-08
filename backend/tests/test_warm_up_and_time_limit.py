"""GA worker warm-up at start-up, and the run time limit end to end (task A.5.4)."""

import logging
import random
import time
from concurrent.futures import Future

from helpers import instance_from_input

from app import config
from app.db.models import Run
from app.db.session import SessionLocal
from app.ga.placement import check_solution
from app.services import executor as worker_pool
from app.services import run_service


def _run_count() -> int:
    with SessionLocal() as session:
        return session.query(Run).count()


def test_warm_up_solves_without_a_database_row(client):
    before = _run_count()
    assert run_service.warm_up() == 1
    assert _run_count() == before


class _FakeExecutor:
    def __init__(self, fail: bool = False) -> None:
        self.fail = fail
        self.submitted = []
        self.future = Future()

    def submit(self, fn, *args):  # noqa: ANN001, ANN002
        if self.fail:
            raise RuntimeError("cannot start a process")
        self.submitted.append(fn)
        return self.future  # never finished here: start_warm_up must not wait for it


def test_start_warm_up_submits_and_does_not_wait(monkeypatch, caplog):
    executor = _FakeExecutor()
    monkeypatch.setattr(worker_pool, "get_executor", lambda: executor)
    started = time.perf_counter()
    run_service.start_warm_up()
    assert time.perf_counter() - started < 0.5
    assert executor.submitted == [run_service.warm_up]
    with caplog.at_level(logging.INFO, logger=run_service.logger.name):
        executor.future.set_result(1)
    assert "GA worker warmed up" in caplog.text


def test_warm_up_failure_only_logs_a_warning(monkeypatch, caplog):
    executor = _FakeExecutor()
    monkeypatch.setattr(worker_pool, "get_executor", lambda: executor)
    run_service.start_warm_up()
    with caplog.at_level(logging.WARNING, logger=run_service.logger.name):
        executor.future.set_exception(RuntimeError("boom"))
    assert "GA worker warm-up failed: boom" in caplog.text


def test_warm_up_that_cannot_start_only_logs_a_warning(monkeypatch, caplog):
    monkeypatch.setattr(worker_pool, "get_executor", lambda: _FakeExecutor(fail=True))
    with caplog.at_level(logging.WARNING, logger=run_service.logger.name):
        run_service.start_warm_up()  # does not raise
    assert "GA worker warm-up could not start" in caplog.text


def test_warm_up_skipped_with_the_inline_executor(client, monkeypatch):
    called = []
    monkeypatch.setattr(run_service, "warm_up", lambda: called.append(1))
    run_service.start_warm_up()  # the tests use the inline executor
    assert called == []


def _fifty_task_max_settings() -> dict:
    rng = random.Random(50)
    names = [f"T{i}" for i in range(50)]
    tasks = [{"name": x, "time": rng.randint(1, 10),
              "predecessors": [p for p in names[:i] if rng.random() < 0.05]} for i, x in enumerate(names)]
    return {
        "tasks": tasks, "working_time_per_day": 480, "production_per_day": 48,  # C = 10
        "ga_settings": {"population_size": 500, "max_generations": 1000, "crossover_rate": 0.8,
                        "mutation_rate": 0.1, "elitism_count": 20, "tournament_size": 20,
                        "stagnation_limit": 1000, "seed": 1},
    }


def test_time_limit_returns_the_best_so_far(client, monkeypatch):
    monkeypatch.setattr(config, "MAX_RUN_SECONDS", 2.0)
    body = _fifty_task_max_settings()
    started = time.perf_counter()
    created = client.post("/runs", json=body)  # the inline executor finishes the run inside the request
    elapsed = time.perf_counter() - started
    assert created.status_code == 202
    status = client.get(f"/runs/{created.json()['run_id']}").json()
    assert status["status"] == "succeeded"
    ga = status["result"]["ga"]
    assert ga["stop_reason"] == "time_limit"
    assert 0 < ga["generations_run"] < 1000
    assert elapsed < 2.0 + 3.0  # the limit plus one generation and the result, with room for a slow machine
    stations = [[t["name"] for t in s["tasks"]] for s in status["result"]["solution"]["stations"]]
    assert check_solution(instance_from_input(body), stations) == []
