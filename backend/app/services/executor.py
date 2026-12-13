"""Where runs execute. The GA is CPU-bound, so it runs in a separate process.

A worker process that dies (killed, out of memory) breaks the whole ProcessPoolExecutor: every later submit
raises BrokenProcessPool. submit_job then starts a new pool once, so the next run works without a server restart.
If that new pool breaks too before it has finished any job, it is not rebuilt again (no rebuild loop): an error is
logged and runs fail with worker_crashed until the server is restarted.
"""

from __future__ import annotations

import logging
import multiprocessing
import os
import threading
import time
from collections.abc import Callable
from concurrent.futures import Future, ProcessPoolExecutor
from concurrent.futures.process import BrokenProcessPool
from functools import partial

from app import config


class InlineExecutor:
    """Runs the job immediately in the same process (used by tests)."""

    def submit(self, fn, *args):  # noqa: ANN001, ANN002
        fn(*args)

    def shutdown(self, wait: bool = True) -> None:
        pass


logger = logging.getLogger(__name__)

_executor = None
_lock = threading.Lock()  # guards _executor, _unproven and _given_up (same style as run_service._create_lock)
_unproven = False  # True from a rebuild until a job on the new pool has finished
_given_up = False  # the rebuilt pool broke before finishing any job: no more rebuilds
PARENT_CHECK_SECONDS = 2.0


def _exit_when_parent_dies() -> None:
    """A worker whose server was hard-killed would otherwise live on (idle forever, or until its run ends).
    The run's late write would be ignored anyway (the run is marked failed on the next server start)."""
    parent = multiprocessing.parent_process()
    while True:
        time.sleep(PARENT_CHECK_SECONDS)
        if parent is None or not parent.is_alive():
            os._exit(1)


def _mark_worker() -> None:
    """Runs first in every worker process, before the database module is imported there."""
    config.IN_WORKER = True
    threading.Thread(target=_exit_when_parent_dies, name="parent-watch", daemon=True).start()


def _new_executor():  # noqa: ANN202
    if config.RUN_EXECUTOR == "inline":
        return InlineExecutor()
    # 'spawn' gives every worker a fresh interpreter, which avoids sharing
    # database connections across processes.
    return ProcessPoolExecutor(
        max_workers=config.MAX_WORKER_PROCESSES,
        mp_context=multiprocessing.get_context("spawn"),
        initializer=_mark_worker,
    )


def get_executor():  # noqa: ANN201
    global _executor
    with _lock:
        if _executor is None:
            _executor = _new_executor()
        return _executor


def replace_broken(broken: object) -> bool:
    """Replace the broken pool `broken` with a new one, once. True when a usable pool is now in place."""
    global _executor, _unproven, _given_up
    with _lock:
        if _given_up:
            return False
        if _executor is not broken:  # another thread replaced it already (or the server is shutting down)
            return _executor is not None
        if _unproven:
            _given_up = True
            logger.error("the new GA worker pool broke before finishing any job; not rebuilding it again. "
                         "Runs fail with worker_crashed until the server is restarted")
            return False
        logger.warning("GA worker pool is broken (a worker process died); starting a new one")
        # Not inline: this may run in the broken pool's own manager thread, inside a future's done callback,
        # while that thread holds the pool's shutdown lock (terminate_broken); shutdown() takes the same lock.
        threading.Thread(target=broken.shutdown, kwargs={"wait": False}, name="close-broken-pool",
                         daemon=True).start()
        _executor = _new_executor()
        _unproven = True
        return True


def submit_job(fn: Callable, *args: object, on_crash: Callable[[], None]) -> Future | None:
    """Run fn(*args) in a worker. A pool found broken at submit is replaced and the job submitted once more
    (it never started). If the worker dies while the job runs, the pool is replaced and on_crash is called.
    Returns the future (None with the inline executor)."""
    executor = get_executor()
    try:
        future = executor.submit(fn, *args)
    except BrokenProcessPool:
        if not replace_broken(executor):
            on_crash()
            return None
        executor = get_executor()
        try:
            future = executor.submit(fn, *args)
        except BrokenProcessPool:
            replace_broken(executor)  # logs the error and gives up: the new pool is still unproven
            on_crash()
            return None
    if future is not None:
        future.add_done_callback(partial(_job_done, executor, on_crash))
    return future


def _job_done(executor: object, on_crash: Callable[[], None], future: Future) -> None:
    global _unproven
    if future.cancelled():
        return
    if isinstance(future.exception(), BrokenProcessPool):
        replace_broken(executor)
        on_crash()
        return
    with _lock:
        if executor is _executor:
            _unproven = False  # this pool has finished a job: it may be rebuilt again after a later crash


def shutdown_executor() -> None:
    global _executor, _unproven, _given_up
    with _lock:
        if _executor is not None:
            _executor.shutdown(wait=False)
            _executor = None
        _unproven = _given_up = False
