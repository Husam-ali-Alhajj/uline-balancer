"""Delete old guest runs by hand (the server also does this at start-up). From backend/:

    python -m app.scripts.cleanup              # uses GUEST_RUN_RETENTION_DAYS (default 7)
    python -m app.scripts.cleanup --days 30

Uses the same database as the server (DATABASE_URL in backend/.env).
"""

from __future__ import annotations

import argparse

from app import config
from app.services.run_service import delete_old_guest_runs


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Delete guest runs that finished more than N days ago.")
    parser.add_argument("--days", type=float, default=config.GUEST_RUN_RETENTION_DAYS,
                        help="retention in days (default: GUEST_RUN_RETENTION_DAYS); 0 deletes nothing")
    days = parser.parse_args(argv).days
    if days <= 0:
        print("Nothing deleted: guest cleanup is off (retention 0 days).")
        return 0
    deleted = delete_old_guest_runs(days)
    print(f"Deleted {deleted} guest runs that finished more than {days:g} days ago.")
    return deleted


if __name__ == "__main__":
    main()
