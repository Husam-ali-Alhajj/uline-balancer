import time
from collections.abc import Iterator

from sqlalchemy import create_engine, event, exc
from sqlalchemy.orm import Session, sessionmaker

from app import config

# Every round trip to Supabase costs about 70 ms from the development machine, so a request should need one.
IDLE_PING_SECONDS = 30.0  # a connection unused this long is checked before use (it may have been dropped)
POOL_RECYCLE_SECONDS = 1800  # and no connection is kept longer than this

_url = config.database_url()
_connect_args = {"check_same_thread": False} if _url.startswith("sqlite") else {}
# A GA worker process imports this module fresh, after the executor marked it, and gets a smaller pool.
if config.IN_WORKER:
    _pool = {"pool_size": config.DB_WORKER_POOL_SIZE, "max_overflow": config.DB_WORKER_MAX_OVERFLOW}
else:
    _pool = {"pool_size": config.DB_POOL_SIZE, "max_overflow": config.DB_MAX_OVERFLOW}
engine = create_engine(_url, pool_recycle=POOL_RECYCLE_SECONDS, connect_args=_connect_args, **_pool)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


# Instead of pool_pre_ping, which pings on every checkout (one extra round trip per request), ping only a
# connection that sat idle long enough to have been dropped. A failed ping makes the pool discard the
# connection and open a new one, so the request does not fail.
@event.listens_for(engine, "checkin")
def _remember_checkin(dbapi_connection, connection_record) -> None:  # noqa: ANN001
    connection_record.info["checked_in_at"] = time.monotonic()


@event.listens_for(engine, "checkout")
def _ping_if_idle(dbapi_connection, connection_record, connection_proxy) -> None:  # noqa: ANN001
    checked_in_at = connection_record.info.get("checked_in_at")
    if checked_in_at is None or time.monotonic() - checked_in_at < IDLE_PING_SECONDS:
        return  # new, or used moments ago
    try:
        alive = engine.dialect.do_ping(dbapi_connection)
    except Exception as error:  # any failure means the connection cannot be used
        raise exc.DisconnectionError() from error
    if not alive:
        raise exc.DisconnectionError()


def get_session() -> Iterator[Session]:
    """FastAPI dependency: one session per request."""
    with SessionLocal() as session:
        yield session


def get_read_session() -> Iterator[Session]:
    """FastAPI dependency for read-only requests. Autocommit: each SELECT runs on its own, without the BEGIN and
    ROLLBACK round trips a transaction would add. Never write through this session."""
    with SessionLocal() as session:
        session.connection(execution_options={"isolation_level": "AUTOCOMMIT"})
        yield session
