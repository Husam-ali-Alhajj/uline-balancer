"""Where runs execute. The GA is CPU-bound, so it runs in a separate process."""

from __future__ import annotations

import multiprocessing
import os
import threading
import time
from concurrent.futures import ProcessPoolExecutor

from app import config


class InlineExecutor:
    """Runs the job immediately in the same process (used by tests)."""

    def submit(self, fn, *args):  # noqa: ANN001, ANN002
        fn(*args)

    def shutdown(self, wait: bool = True) -> None:
        pass


_executor = None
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


def get_executor():  # noqa: ANN201
    global _executor
    if _executor is None:
        if config.RUN_EXECUTOR == "inline":
            _executor = InlineExecutor()
        else:
            # 'spawn' gives every worker a fresh interpreter, which avoids sharing
            # database connections across processes.
            _executor = ProcessPoolExecutor(
                max_workers=config.MAX_WORKER_PROCESSES,
                mp_context=multiprocessing.get_context("spawn"),
                initializer=_mark_worker,
            )
    return _executor


def shutdown_executor() -> None:
    global _executor
    if _executor is not None:
        _executor.shutdown(wait=False)
        _executor = None
