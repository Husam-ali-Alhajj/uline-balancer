"""Rate limit on POST /runs (services/rate_limit.py): per client IP, sliding 60 s window, 429 rate_limited."""

import pytest
from fastapi.testclient import TestClient

from app import main
from app.services.rate_limit import SlidingWindowLimiter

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
