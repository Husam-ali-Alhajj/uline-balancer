import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import config
from app.api import auth, health, runs, validate
from app.api.errors import register_error_handlers
from app.services import run_service
from app.services.executor import get_executor, shutdown_executor
from app.services.rate_limit import SlidingWindowLimiter, client_key, retry_after_header


@asynccontextmanager
async def lifespan(_: FastAPI):  # noqa: ANN201
    run_service.mark_stale_runs_failed()
    deleted = run_service.delete_old_guest_runs(config.GUEST_RUN_RETENTION_DAYS)
    logger.info("deleted %d guest runs older than %g days", deleted, config.GUEST_RUN_RETENTION_DAYS)
    get_executor()
    run_service.start_warm_up()  # does not wait: /health answers while the worker starts
    yield
    shutdown_executor()


logger = logging.getLogger(__name__)


app = FastAPI(title="U-Line Balancing API", version="0.1.0", lifespan=lifespan)


@app.middleware("http")
async def limit_body_size(request: Request, call_next):  # noqa: ANN001, ANN201
    # Basic guard using the declared length (chunked uploads are not covered).
    length = request.headers.get("content-length")
    if length is not None and length.isdigit() and int(length) > config.MAX_BODY_BYTES:
        return JSONResponse(
            status_code=413,
            content={"error": {"code": "payload_too_large", "message": "Request body is too large.", "details": []}},
        )
    return await call_next(request)


run_limiter = SlidingWindowLimiter(config.RATE_LIMIT_RUNS_PER_MINUTE)


@app.middleware("http")
async def limit_run_rate(request: Request, call_next):  # noqa: ANN001, ANN201
    # Every POST /runs counts, also one that fails validation later (POST /validate is not limited).
    if request.method == "POST" and request.url.path.rstrip("/") == "/runs":
        connection = request.client.host if request.client else None
        key = client_key(request.headers, connection, config.CLIENT_IP_SOURCE)
        wait = run_limiter.check(key)
        if wait > 0:
            return JSONResponse(
                status_code=429,
                headers={"Retry-After": retry_after_header(wait)},
                content={"error": {"code": "rate_limited",
                                   "message": "Too many runs started. Try again in a minute.", "details": []}},
            )
    return await call_next(request)


sign_in_limiter = SlidingWindowLimiter(config.AUTH_RATE_LIMIT_PER_MINUTE)


@app.middleware("http")
async def limit_sign_in_rate(request: Request, call_next):  # noqa: ANN001, ANN201
    # Every POST /auth/sign-in counts, also a wrong password or an invalid body: slows down password guessing.
    if request.method == "POST" and request.url.path.rstrip("/") == "/auth/sign-in":
        connection = request.client.host if request.client else None
        key = client_key(request.headers, connection, config.CLIENT_IP_SOURCE)
        wait = sign_in_limiter.check(key)
        if wait > 0:
            return JSONResponse(
                status_code=429,
                headers={"Retry-After": retry_after_header(wait)},
                content={"error": {"code": "rate_limited",
                                   "message": "Too many sign-in attempts. Try again in a minute.", "details": []}},
            )
    return await call_next(request)


@app.middleware("http")
async def catch_unexpected_errors(request: Request, call_next):  # noqa: ANN001, ANN201
    # Registered after the other middleware and before CORS, so it wraps everything except CORS: an unexpected
    # error still gets the standard format and CORS headers (Starlette's own handler sits outside CORS).
    try:
        return await call_next(request)
    except Exception:
        logger.exception("unhandled error on %s %s", request.method, request.url.path)  # traceback: server only
        return JSONResponse(
            status_code=500,
            content={"error": {"code": "internal_error", "message": "Unexpected server error", "details": []}},
        )


# Added after the size and rate limits and the error catcher, so CORS headers are also on their responses.
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],  # Authorization: the sign-in token (docs/FRONTEND_AUTH.md)
    expose_headers=["Retry-After"],  # so the browser can read the wait time on a 429
)

register_error_handlers(app)
app.include_router(health.router)
app.include_router(validate.router)
app.include_router(runs.router)
app.include_router(auth.router)
