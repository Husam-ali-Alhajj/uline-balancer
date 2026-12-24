"""Run lifecycle: create, execute (in a worker process), read, list, delete."""

from __future__ import annotations

import logging
import threading
import uuid
from concurrent.futures import Future
from datetime import UTC, datetime, timedelta
from functools import partial

from sqlalchemy import delete, func, null, select, update
from sqlalchemy.orm import Session

from app.db.models import Run
from app.db.session import SessionLocal
from app.schemas.problem import ProblemInput
from app.schemas.result import RunResult
from app.schemas.run import RunError, RunProgress, RunStatus, RunSummary
from app.services import executor as worker_pool
from app.services.solver import SolverError, solve_problem

logger = logging.getLogger(__name__)
ACTIVE = ("queued", "running")
_create_lock = threading.Lock()  # see create_run_within_cap


def _now() -> datetime:
    return datetime.now(UTC)


def _aware(value: datetime | None) -> datetime | None:
    # SQLite returns naive datetimes; they are always UTC here.
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value


def create_run(session: Session, problem: ProblemInput, owner_id: uuid.UUID | None = None) -> Run:
    """owner_id: the signed-in user's id, or None for a guest run."""
    run = Run(
        id=uuid.uuid4(),
        owner_id=owner_id,
        title=problem.title,
        status="queued",
        input=problem.model_dump(mode="json"),
        created_at=_now(),
    )
    session.add(run)
    session.commit()
    return run


def create_run_within_cap(
    session: Session, problem: ProblemInput, max_active: int, owner_id: uuid.UUID | None = None
) -> Run | None:
    """Create a run unless `max_active` runs are already queued or running (then return None).

    The lock makes the count and the insert one step, so concurrent requests cannot all pass the
    check. It is per process: the server must run as a single uvicorn process (backend/README.md).
    """
    with _create_lock:
        if count_active(session) >= max_active:
            return None
        return create_run(session, problem, owner_id)


def start_run(run_id: str) -> None:
    worker_pool.submit_job(execute_run, run_id, on_crash=partial(_worker_crashed, run_id))


WORKER_CRASHED = {"code": "worker_crashed",
                  "message": "The calculation stopped unexpectedly. Please start it again."}


def _worker_crashed(run_id: str) -> None:
    """The worker process died (or no working pool was left): the run can never finish, so mark it failed."""
    key = uuid.UUID(run_id)
    for expected in ("queued", "running"):
        if _update_if_status(key, expected, status="failed", error=dict(WORKER_CRASHED), finished_at=_now()):
            logger.warning("run %s failed: its GA worker process died", run_id)
            return


# A tiny problem for warm_up: two tasks, cycle time 5, the smallest GA settings. No database row.
WARM_UP_PROBLEM = {
    "tasks": [{"name": "A", "time": 2}, {"name": "B", "time": 3, "predecessors": ["A"]}],
    "working_time_per_day": 5,
    "production_per_day": 1,
    "ga_settings": {"population_size": 10, "max_generations": 10, "seed": 1},
}


def warm_up() -> int:
    """Runs in a GA worker at server start-up: starting the process and importing the solver, the GA and the
    recommender there costs a few seconds, which the first user run would otherwise pay. Touches no database."""
    return solve_problem(ProblemInput.model_validate(WARM_UP_PROBLEM)).solution.num_stations


def start_warm_up() -> None:
    """Starts one worker with the warm-up job and returns at once; a failure is only logged as a warning.
    Skipped with the inline executor (tests), where there is no worker to start."""
    if isinstance(worker_pool.get_executor(), worker_pool.InlineExecutor):
        return
    try:
        # a crash breaks the pool: submit_job replaces it, and _log_warm_up logs the warning
        future = worker_pool.submit_job(warm_up, on_crash=lambda: None)
    except Exception as exc:  # the warm-up is optional; the server must still start
        logger.warning("GA worker warm-up could not start: %s", exc)
        return
    if future is not None:
        future.add_done_callback(_log_warm_up)


def _log_warm_up(future: Future) -> None:
    if future.cancelled():
        return
    if future.exception() is not None:
        logger.warning("GA worker warm-up failed: %s", future.exception())
    else:
        logger.info("GA worker warmed up")


def count_active(session: Session) -> int:
    stmt = select(func.count()).select_from(Run).where(Run.status.in_(ACTIVE))
    return session.execute(stmt).scalar_one()


def mark_stale_runs_failed() -> None:
    """On startup: a run left queued/running by a restart would hang forever."""
    with SessionLocal() as session:
        session.execute(
            update(Run)
            .where(Run.status.in_(ACTIVE))
            .values(
                status="failed",
                finished_at=_now(),
                error={"code": "server_restarted", "message": "The server restarted during this run."},
            )
        )
        session.commit()


def delete_old_guest_runs(retention_days: float, now: datetime | None = None) -> int:
    """Delete guest runs (no owner) that finished more than `retention_days` ago; returns how many.

    Nobody can delete a guest run through the API, so this keeps them from piling up (docs/DECISIONS.md,
    "Guest-run cleanup"). Queued and running runs are never touched, and neither is any owned run.
    A finished run without finished_at (not expected) counts from created_at. retention_days <= 0: off.
    """
    if retention_days <= 0:
        return 0
    cutoff = (now or _now()) - timedelta(days=retention_days)
    with SessionLocal() as session:
        outcome = session.execute(
            delete(Run).where(
                Run.owner_id.is_(None),
                Run.status.not_in(ACTIVE),
                func.coalesce(Run.finished_at, Run.created_at) < cutoff,
            )
        )
        session.commit()
        return outcome.rowcount


def get_run(session: Session, run_id: str) -> Run | None:
    try:
        key = uuid.UUID(run_id)
    except ValueError:
        return None
    return session.get(Run, key)


def get_visible_run(session: Session, run_id: str, user_id: uuid.UUID | None) -> Run | None:
    """The run if the caller may see it, else None (the API answers 404 either way).

    A guest run (no owner) is readable by anyone who has its id; an owned run only by its owner.
    """
    run = get_run(session, run_id)
    if run is None or (run.owner_id is not None and run.owner_id != user_id):
        return None
    return run


def can_delete(run: Run, user_id: uuid.UUID | None) -> bool:
    """Only the owner deletes. A guest run has no owner, so nobody deletes it through the API."""
    return user_id is not None and run.owner_id == user_id


def to_status(run: Run) -> RunStatus:
    progress = None
    if run.progress_generation is not None and run.progress_max:
        progress = RunProgress(generation=run.progress_generation, max_generations=run.progress_max)
    return RunStatus(
        run_id=str(run.id),
        status=run.status,
        title=run.title,
        created_at=_aware(run.created_at),
        started_at=_aware(run.started_at),
        finished_at=_aware(run.finished_at),
        progress=progress,
        error=RunError(**run.error) if run.error else None,
        input=run.input,
        result=RunResult.model_validate(run.result) if run.status == "succeeded" and run.result else None,
    )


def list_runs(session: Session, user_id: uuid.UUID | None, limit: int = 50) -> list[RunSummary]:
    """The caller's runs, newest first. Guest runs are never listed, so a guest gets []."""
    if user_id is None:
        return []
    stmt = select(Run).where(Run.owner_id == user_id).order_by(Run.created_at.desc()).limit(limit)
    runs = session.execute(stmt).scalars()
    summaries = []
    for run in runs:
        result = run.result or {}
        summaries.append(
            RunSummary(
                run_id=str(run.id),
                title=run.title,
                status=run.status,
                created_at=_aware(run.created_at),
                task_count=len(run.input.get("tasks", [])),
                num_stations=result.get("solution", {}).get("num_stations"),
                efficiency=result.get("metrics", {}).get("efficiency"),
            )
        )
    return summaries


def delete_run(session: Session, run: Run) -> None:
    session.delete(run)
    session.commit()


# ---- worker side: runs in a separate process (or inline in tests) ----------------


def _update_if_status(run_id: uuid.UUID, expected: str, **values: object) -> bool:
    """Update the run only while it still has status `expected`. Returns False if it did not.

    A worker can outlive the server that started it; by then the restarted server has marked
    the run failed (server_restarted), and the worker must not overwrite that.
    """
    with SessionLocal() as session:
        outcome = session.execute(
            update(Run).where(Run.id == run_id, Run.status == expected).values(**values)
        )
        session.commit()
        return outcome.rowcount == 1


class _ProgressWriter:
    """Writes a run's latest progress from a background thread, at most once per `interval` seconds.

    The GA only records the latest generation and never waits for the database: on a remote
    database one write takes over a second, which used to slow the GA down by the same amount.
    """

    def __init__(self, run_id: uuid.UUID, interval: float = 1.0) -> None:
        self._run_id = run_id
        self._interval = interval
        self._lock = threading.Lock()
        self._latest: tuple[int, int] | None = None
        self._written: tuple[int, int] | None = None
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._loop, daemon=True)

    def start(self) -> None:
        self._thread.start()

    def update(self, generation: int, max_generations: int) -> None:
        with self._lock:
            self._latest = (generation, max_generations)

    def stop(self) -> dict:
        """Stop the thread and return the latest progress, to be written with the final status."""
        self._stop.set()
        self._thread.join()
        with self._lock:
            latest = self._latest
        if latest is None:
            return {}
        return {"progress_generation": latest[0], "progress_max": latest[1]}

    def _loop(self) -> None:
        while not self._stop.wait(self._interval):
            with self._lock:
                latest = self._latest
            if latest is None or latest == self._written:
                continue
            try:
                _update_if_status(
                    self._run_id, "running", progress_generation=latest[0], progress_max=latest[1]
                )
                self._written = latest
            except Exception:  # a failed progress write must not stop the run; retried next tick
                logger.warning("progress write for run %s failed", self._run_id, exc_info=True)


def _fail(run_id: uuid.UUID, code: str, message: str, final_progress: dict) -> None:
    error = {"code": code, "message": message}
    if not _update_if_status(
        run_id, "running", status="failed", error=error, finished_at=_now(), **final_progress
    ):
        logger.warning("run %s is no longer running; discarding its error %s", run_id, code)


def execute_run(run_id: str) -> None:
    key = uuid.UUID(run_id)
    with SessionLocal() as session:
        run = session.get(Run, key)
        if run is None:
            return
        data = run.input
    if not _update_if_status(key, "queued", status="running", started_at=_now()):
        logger.warning("run %s is no longer queued; not starting it", run_id)
        return
    problem = ProblemInput.model_validate(data)

    writer = _ProgressWriter(key)
    writer.start()
    try:
        result = solve_problem(problem, writer.update)
    except SolverError as exc:
        _fail(key, exc.code, str(exc), writer.stop())
        return
    except Exception:
        logger.exception("run %s failed", run_id)
        _fail(key, "internal_error", "The run failed unexpectedly. Please try again.", writer.stop())
        return
    # the latest progress is written together with the final status
    final_progress = writer.stop()

    stored = _update_if_status(
        key,
        "running",
        status="succeeded",
        result=result.model_dump(mode="json"),
        model_version=result.model_version,
        error=null(),
        finished_at=_now(),
        **final_progress,
    )
    if not stored:
        logger.warning("run %s was marked failed while it ran; discarding its result", run_id)
