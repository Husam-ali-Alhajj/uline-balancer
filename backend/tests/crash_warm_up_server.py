"""Test launcher (not a test module): the real app with a warm-up job that kills its own worker process.

    python tests/crash_warm_up_server.py PORT

Used by tests/test_broken_pool.py. The GA workers are started with 'spawn' and re-import this file, so
everything runs under the main guard.
"""

import os
import sys
from functools import partial
from pathlib import Path

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    import uvicorn

    from app.services import run_service

    # os._exit(1) in the worker: the process dies like a crash, which breaks the pool
    run_service.warm_up = partial(os._exit, 1)

    from app.main import app

    uvicorn.run(app, host="127.0.0.1", port=int(sys.argv[1]), log_level="warning")
