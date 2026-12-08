"""Live check of the guest-run cleanup (run_service.delete_old_guest_runs) on the configured database.

    python scripts/check_guest_cleanup.py

Uses the app's own database settings (DATABASE_URL from the environment or backend/.env). It:
  1. refuses to run if any existing guest run is already older than the 7-day retention, so the cleanup it calls
     can only ever delete the row this script inserts;
  2. inserts ONE finished guest run titled "A43-CLEANUP-CHECK", finished 8 days ago;
  3. calls delete_old_guest_runs(7) with the same clock as the check in step 1;
  4. checks that the marked row is gone and that every row that existed before is still there.
Prints only the database kind, counts and PASS / FAIL / REFUSED (exit code 0 / 1 / 2). If something goes wrong
after the insert, the marked row (and only that row, by its id) is removed again.
"""

from __future__ import annotations

import sys
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import delete, func, select  # noqa: E402

from app.db.models import Run  # noqa: E402
from app.db.session import SessionLocal, engine  # noqa: E402
from app.services import run_service  # noqa: E402

RETENTION_DAYS = 7
MARKER_TITLE = "A43-CLEANUP-CHECK"


def all_ids() -> set[uuid.UUID]:
    with SessionLocal() as session:
        return set(session.scalars(select(Run.id)))


def would_be_deleted(now: datetime) -> int:
    """Rows delete_old_guest_runs(RETENTION_DAYS, now) would delete: the same condition as run_service."""
    cutoff = now - timedelta(days=RETENTION_DAYS)
    with SessionLocal() as session:
        return session.scalar(select(func.count()).select_from(Run).where(
            Run.owner_id.is_(None),
            Run.status.not_in(run_service.ACTIVE),
            func.coalesce(Run.finished_at, Run.created_at) < cutoff,
        ))


def main() -> int:
    print(f"database: {engine.dialect.name}")
    now = datetime.now(UTC)  # one clock for the safety check and the cleanup, so no row can age in between

    old = would_be_deleted(now)
    if old:
        print(f"REFUSED: {old} existing guest run(s) are older than {RETENTION_DAYS} days; the cleanup would delete "
              "them too. Nothing was inserted or deleted.")
        return 2

    before = all_ids()
    print(f"runs before: {len(before)}")

    marker = uuid.uuid4()
    eight_days_ago = now - timedelta(days=8)
    with SessionLocal() as session, session.begin():
        session.add(Run(id=marker, title=MARKER_TITLE, status="succeeded", owner_id=None, input={},
                        created_at=eight_days_ago, started_at=eight_days_ago, finished_at=eight_days_ago))
    try:
        after_insert = all_ids()
        print(f"runs after insert: {len(after_insert)}")

        deleted = run_service.delete_old_guest_runs(RETENTION_DAYS, now=now)
        after = all_ids()
        print(f"delete_old_guest_runs({RETENTION_DAYS}) deleted: {deleted}")
        print(f"runs after cleanup: {len(after)}")

        marker_gone = marker not in after
        others_kept = before <= after  # every row that existed before is still there
        new_others = len(after - before)  # runs created meanwhile by the live app (not touched by this script)
        print(f"marked row gone: {marker_gone}; every earlier row kept: {others_kept}; "
              f"rows deleted: {deleted} (expected 1); runs created meanwhile by others: {new_others}")
        ok = marker_gone and others_kept and deleted == 1
        print("PASS" if ok else "FAIL")
        return 0 if ok else 1
    finally:
        with SessionLocal() as session, session.begin():
            session.execute(delete(Run).where(Run.id == marker))  # no-op when the cleanup already removed it


if __name__ == "__main__":
    sys.exit(main())
