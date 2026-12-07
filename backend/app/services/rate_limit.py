"""Rate limit for POST /runs: at most N requests per client IP in any 60-second window (sliding window).

In memory and per process, which fits the rule that the server runs as one uvicorn process (MASTER.md section 14).

Which address is counted (client_key, setting CLIENT_IP_SOURCE):
  - "connection" (default): the TCP peer, request.client.host. Uvicorn runs with --no-proxy-headers (Procfile),
    so this is never rewritten from a header.
  - "xff_last": the LAST entry of X-Forwarded-For, over all header lines; the connection address if there is no
    usable entry. Behind a proxy that APPENDS the address it was connected from (Koyeb does), the last entry is
    written by the proxy, not the client: a client's own "6.6.6.6" ends up in front of the real address. This is
    safe only when that proxy is the only way to reach the app; on a host whose proxy does not append (or where
    the app can be reached directly), the last entry is the client's own text and must not be used.
  - "header:<Name>": the value of that header (e.g. header:True-Client-IP); the connection address if it is
    missing or empty. Safe only when the host's proxy sets that header and replaces any value the client sent.
Used only by the rate limiter; nothing else reads the client address.
"""

from __future__ import annotations

import math
import threading
import time
from collections import deque
from collections.abc import Callable

from starlette.datastructures import Headers

WINDOW_SECONDS = 60.0
_SWEEP_AT = 10_000  # tracked IPs before idle ones are dropped, so memory stays bounded


class SlidingWindowLimiter:
    def __init__(self, limit: int, window_s: float = WINDOW_SECONDS,
                 clock: Callable[[], float] = time.monotonic) -> None:
        self.limit = limit  # 0 = off
        self.window_s = window_s
        self._clock = clock
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def check(self, key: str) -> float:
        """Count one request for `key`. Returns 0 when it is allowed, else the seconds until the next one is."""
        if self.limit <= 0:
            return 0.0
        now = self._clock()
        with self._lock:
            if len(self._hits) >= _SWEEP_AT:
                self._sweep(now)
            hits = self._hits.setdefault(key, deque())
            while hits and hits[0] <= now - self.window_s:
                hits.popleft()
            if len(hits) >= self.limit:
                return hits[0] + self.window_s - now
            hits.append(now)  # a refused request is not counted, so waiting is always enough
            return 0.0

    def _sweep(self, now: float) -> None:
        for key in [k for k, hits in self._hits.items() if not hits or hits[-1] <= now - self.window_s]:
            del self._hits[key]


def client_key(headers: Headers, connection: str | None, source: str) -> str:
    """The address the rate limiter counts (see the module docstring for `source`)."""
    if source == "xff_last":
        entries = [part.strip() for line in headers.getlist("x-forwarded-for") for part in line.split(",")]
        if entries and entries[-1]:
            return entries[-1]
    elif source.startswith("header:"):
        value = (headers.get(source[len("header:"):].strip()) or "").strip()
        if value:
            return value
    return connection or "unknown"



def retry_after_header(seconds: float) -> str:
    return str(max(1, math.ceil(seconds)))
