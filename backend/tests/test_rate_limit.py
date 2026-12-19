"""Rate limit on POST /runs (services/rate_limit.py): per client IP, sliding 60 s window, 429 rate_limited."""

import pytest
from fastapi.testclient import TestClient
from starlette.datastructures import Headers

from app import config, main
from app.services.rate_limit import SlidingWindowLimiter, client_key

SMALL = {
    "tasks": [{"name": "A", "time": 4, "predecessors": []}, {"name": "B", "time": 3, "predecessors": ["A"]}],
    "working_time_per_day": 480,
    "production_per_day": 96,
}


class Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


def test_limit_is_hit_then_the_window_slides():
    clock = Clock()
    limiter = SlidingWindowLimiter(3, clock=clock)
    for _ in range(3):
        assert limiter.check("1.1.1.1") == 0
        clock.now += 10
    assert limiter.check("1.1.1.1") == pytest.approx(30)  # the first hit (t=1000) leaves the window at t=1060
    clock.now = 1059.9
    assert limiter.check("1.1.1.1") > 0
    clock.now = 1060.0
    assert limiter.check("1.1.1.1") == 0  # one slot free again
    assert limiter.check("1.1.1.1") > 0
    clock.now = 1200.0
    assert all(limiter.check("1.1.1.1") == 0 for _ in range(3))  # a quiet minute resets it fully


def test_ips_are_counted_separately():
    limiter = SlidingWindowLimiter(2, clock=Clock())
    assert limiter.check("1.1.1.1") == 0 and limiter.check("1.1.1.1") == 0
    assert limiter.check("1.1.1.1") > 0
    assert limiter.check("2.2.2.2") == 0


def test_zero_turns_it_off():
    limiter = SlidingWindowLimiter(0, clock=Clock())
    assert all(limiter.check("1.1.1.1") == 0 for _ in range(100))


def test_api_returns_429_rate_limited_with_retry_after(client, monkeypatch):
    monkeypatch.setattr(main, "run_limiter", SlidingWindowLimiter(2))
    first = TestClient(main.app, client=("10.0.0.1", 50000))
    other = TestClient(main.app, client=("10.0.0.2", 50000))
    assert [first.post("/runs", json=SMALL).status_code for _ in range(2)] == [202, 202]
    refused = first.post("/runs", json=SMALL)
    assert refused.status_code == 429
    assert refused.json() == {"error": {"code": "rate_limited",
                                        "message": "Too many runs started. Try again in a minute.", "details": []}}
    assert 1 <= int(refused.headers["retry-after"]) <= 60
    assert other.post("/runs", json=SMALL).status_code == 202  # another IP is not affected
    assert first.get("/health").status_code == 200  # only POST /runs is limited
    assert first.post("/validate", json=SMALL).status_code == 200


def test_429_exposes_retry_after_to_the_browser(client, monkeypatch):
    # A browser hides response headers from the page unless CORS exposes them; the frontend needs the wait time.
    monkeypatch.setattr(main, "run_limiter", SlidingWindowLimiter(1))
    browser = TestClient(main.app, client=("10.0.0.9", 50000))
    origin = {"Origin": config.ALLOWED_ORIGINS[0]}
    assert browser.post("/runs", json=SMALL, headers=origin).status_code == 202
    refused = browser.post("/runs", json=SMALL, headers=origin)
    assert refused.status_code == 429
    assert refused.headers["access-control-allow-origin"] == config.ALLOWED_ORIGINS[0]
    exposed = [h.strip().lower() for h in refused.headers["access-control-expose-headers"].split(",")]
    assert "retry-after" in exposed
    assert int(refused.headers["retry-after"]) >= 1


# ---- which address is counted (CLIENT_IP_SOURCE) ----

def xff(*lines: str) -> Headers:
    """Headers holding these X-Forwarded-For lines."""
    return Headers(raw=[(b"x-forwarded-for", line.encode()) for line in lines])


def test_xff_last_uses_the_last_entry():
    assert client_key(xff("1.1.1.1"), "10.0.0.9", "xff_last") == "1.1.1.1"


def test_xff_last_ignores_a_spoofed_first_entry():
    # the client sent "6.6.6.6"; the proxy appended the real address it saw
    assert client_key(xff("6.6.6.6, 1.1.1.1"), "10.0.0.9", "xff_last") == "1.1.1.1"
    assert client_key(xff("6.6.6.6", "1.1.1.1"), "10.0.0.9", "xff_last") == "1.1.1.1"  # same, as two header lines


def test_xff_last_falls_back_to_the_connection_address():
    assert client_key(Headers(), "10.0.0.9", "xff_last") == "10.0.0.9"
    assert client_key(xff("1.1.1.1, "), "10.0.0.9", "xff_last") == "10.0.0.9"  # empty last entry
    assert client_key(Headers(), None, "xff_last") == "unknown"


def test_connection_mode_ignores_the_header():
    assert client_key(xff("1.1.1.1"), "10.0.0.9", "connection") == "10.0.0.9"


def test_api_xff_last_gives_each_last_entry_its_own_bucket(client, monkeypatch):
    monkeypatch.setattr(main, "run_limiter", SlidingWindowLimiter(1))
    monkeypatch.setattr(config, "CLIENT_IP_SOURCE", "xff_last")
    proxy = TestClient(main.app, client=("10.0.0.9", 50000))  # every request arrives from the same proxy
    assert proxy.post("/runs", json=SMALL, headers={"X-Forwarded-For": "1.1.1.1"}).status_code == 202
    assert proxy.post("/runs", json=SMALL, headers={"X-Forwarded-For": "1.1.1.1"}).status_code == 429
    spoof = {"X-Forwarded-For": "6.6.6.6, 1.1.1.1"}  # a fresh first entry does not give a fresh bucket
    assert proxy.post("/runs", json=SMALL, headers=spoof).status_code == 429
    assert proxy.post("/runs", json=SMALL, headers={"X-Forwarded-For": "2.2.2.2"}).status_code == 202
    assert proxy.post("/runs", json=SMALL).status_code == 202  # no header: the proxy's own address, a new bucket


def test_api_connection_mode_ignores_x_forwarded_for(client, monkeypatch):
    monkeypatch.setattr(main, "run_limiter", SlidingWindowLimiter(1))
    monkeypatch.setattr(config, "CLIENT_IP_SOURCE", "connection")
    same = TestClient(main.app, client=("10.0.0.7", 50000))
    assert same.post("/runs", json=SMALL, headers={"X-Forwarded-For": "1.1.1.1"}).status_code == 202
    assert same.post("/runs", json=SMALL, headers={"X-Forwarded-For": "2.2.2.2"}).status_code == 429


def test_header_mode_uses_that_header():
    headers = Headers({"True-Client-IP": " 3.3.3.3 ", "X-Forwarded-For": "1.1.1.1"})
    assert client_key(headers, "10.0.0.9", "header:True-Client-IP") == "3.3.3.3"
    assert client_key(headers, "10.0.0.9", "header:true-client-ip") == "3.3.3.3"  # header names ignore case


def test_header_mode_falls_back_to_the_connection_address():
    assert client_key(Headers({"X-Forwarded-For": "1.1.1.1"}), "10.0.0.9", "header:True-Client-IP") == "10.0.0.9"
    assert client_key(Headers({"True-Client-IP": " "}), "10.0.0.9", "header:True-Client-IP") == "10.0.0.9"


def test_connection_mode_ignores_the_named_header():
    assert client_key(Headers({"True-Client-IP": "3.3.3.3"}), "10.0.0.9", "connection") == "10.0.0.9"


def test_api_header_mode_counts_the_header(client, monkeypatch):
    monkeypatch.setattr(main, "run_limiter", SlidingWindowLimiter(1))
    monkeypatch.setattr(config, "CLIENT_IP_SOURCE", "header:True-Client-IP")
    proxy = TestClient(main.app, client=("10.0.0.9", 50000))
    assert proxy.post("/runs", json=SMALL, headers={"True-Client-IP": "3.3.3.3"}).status_code == 202
    assert proxy.post("/runs", json=SMALL, headers={"True-Client-IP": "3.3.3.3"}).status_code == 429
    assert proxy.post("/runs", json=SMALL, headers={"True-Client-IP": "4.4.4.4"}).status_code == 202
