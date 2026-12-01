"""Round trips per request (app/db/session.py): a pooled connection is pinged only after sitting idle, a dropped
one is replaced without failing the request, and read-only requests run without a transaction."""

from sqlalchemy import event

from app.db import session as db

SIX_TASK = {
    "tasks": [
        {"name": "A", "time": 4, "predecessors": []},
        {"name": "B", "time": 3, "predecessors": ["A"]},
    ],
    "working_time_per_day": 480,
    "production_per_day": 96,
}


def _count_pings(monkeypatch) -> list:  # noqa: ANN001
    pings = []
    original = db.engine.dialect.do_ping
    monkeypatch.setattr(db.engine.dialect, "do_ping", lambda conn: (pings.append(1), original(conn))[1])
    return pings


def _run_id(client) -> str:  # noqa: ANN001
    response = client.post("/runs", json=SIX_TASK)
    assert response.status_code == 202
    return response.json()["run_id"]


def test_no_ping_on_a_recently_used_connection(client, monkeypatch):
    run_id = _run_id(client)
    pings = _count_pings(monkeypatch)
    for _ in range(3):
        assert client.get(f"/runs/{run_id}").status_code == 200
    assert pings == []


def test_idle_connection_is_pinged_and_a_dropped_one_replaced(client, monkeypatch):
    run_id = _run_id(client)
    pings = _count_pings(monkeypatch)
    monkeypatch.setattr(db, "IDLE_PING_SECONDS", 0.0)  # every pooled connection counts as idle
    for record in list(db.engine.pool._pool.queue):  # drop them behind the pool's back
        record.dbapi_connection.close()
    try:
        response = client.get(f"/runs/{run_id}")
    finally:
        db.engine.dispose()  # the other closed connections would break later tests once the limit is back to 30 s
    assert response.status_code == 200 and response.json()["run_id"] == run_id
    assert pings  # the dead connection was detected by the ping, not by a failing query


def test_get_requests_run_in_autocommit(client):
    """Autocommit sends no BEGIN and leaves nothing to roll back: one round trip per SELECT."""
    run_id = _run_id(client)
    levels = []

    def listener(conn, cursor, statement, parameters, context, executemany):  # noqa: ANN001
        levels.append(conn.get_execution_options().get("isolation_level"))

    event.listen(db.engine, "before_cursor_execute", listener)
    try:
        assert client.get(f"/runs/{run_id}").status_code == 200
        assert client.get("/runs").status_code == 200
    finally:
        event.remove(db.engine, "before_cursor_execute", listener)
    assert levels and set(levels) == {"AUTOCOMMIT"}
