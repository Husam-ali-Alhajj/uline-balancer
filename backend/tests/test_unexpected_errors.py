"""An unexpected exception answers 500 in the standard error format, keeps CORS headers, and reveals nothing."""

import logging

import pytest
from fastapi.testclient import TestClient

from app import config, main

BOOM_PATH = "/test-only/boom"


@pytest.fixture
def boom_client(client):  # noqa: ARG001  (the session client creates the database first)
    def boom():
        raise RuntimeError("secret detail from /internal/path.py: SELECT * FROM runs")

    main.app.add_api_route(BOOM_PATH, boom, methods=["GET"])  # exists only while this test runs
    try:
        yield TestClient(main.app)
    finally:
        main.app.router.routes[:] = [r for r in main.app.router.routes if getattr(r, "path", None) != BOOM_PATH]


def test_unexpected_error_is_500_in_the_standard_format(boom_client, caplog):
    origin = config.ALLOWED_ORIGINS[0]
    with caplog.at_level(logging.ERROR, logger="app.main"):
        response = boom_client.get(BOOM_PATH, headers={"Origin": origin})
    assert response.status_code == 500
    assert response.json() == {"error": {"code": "internal_error", "message": "Unexpected server error", "details": []}}
    assert response.headers["access-control-allow-origin"] == origin
    for leak in ("Traceback", "RuntimeError", "secret detail", ".py", "SELECT"):
        assert leak not in response.text
    # the traceback is logged on the server instead
    assert any(r.exc_info and "secret detail" in str(r.exc_info[1]) for r in caplog.records)


def test_other_origins_still_get_no_cors_header(boom_client):
    response = boom_client.get(BOOM_PATH, headers={"Origin": "http://evil.example"})
    assert response.status_code == 500
    assert "access-control-allow-origin" not in response.headers


def test_the_route_is_gone_after_the_test(client):
    assert client.get(BOOM_PATH).status_code == 404
