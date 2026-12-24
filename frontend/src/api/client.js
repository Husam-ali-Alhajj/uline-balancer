// The ONLY place that calls fetch, and the only place that adds the sign-in token.
// Everything else goes through src/api/runs.js and src/api/auth.js. The frontend never calls Supabase.
import { GENERIC_ERROR, UNREACHABLE, detailText, errorText } from "../lib/messages.js";
import { clearSession, getAccessToken, loadSession, refresh } from "./auth.js";

// The API address comes only from VITE_API_URL; the local default is for `npm run dev` only (a production build
// without VITE_API_URL is stopped in vite.config.js).
const BASE_URL = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://localhost:8000" : "");

export const SESSION_ENDED_MESSAGE = "Your session ended. Sign in again.";
const AUTH_UNAVAILABLE_MESSAGE = "Sign-in cannot be checked right now, try again shortly.";
const DEFAULT_RETRY_AFTER_S = 60; // a 429 without a readable Retry-After header

// A request waiting longer than this counts as slow (the free backend may be waking up).
export const SLOW_AFTER_MS = 3000;

export class ApiError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details; // [{ field, message }]
  }
}

// Slow in-flight requests, read by React through useSyncExternalStore(subscribe, getSnapshot).
let slowCount = 0;
const listeners = new Set();

function setSlowCount(next) {
  slowCount = next;
  listeners.forEach((listener) => listener());
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getSnapshot = () => slowCount > 0; // true while at least one request is slow

async function trackedFetch(url, options) {
  let slow = false;
  const timer = setTimeout(() => {
    slow = true;
    setSlowCount(slowCount + 1);
  }, SLOW_AFTER_MS);
  try {
    return await fetch(url, options);
  } catch (err) {
    if (options.signal?.aborted) throw err; // cancelled by the caller (AbortController): not a network failure
    throw new ApiError(0, "network_error", UNREACHABLE);
  } finally {
    clearTimeout(timer);
    if (slow) setSlowCount(slowCount - 1);
  }
}

// The session ended (our API rejected the token): AuthProvider listens and opens the sign-in page.
const sessionEndedListeners = new Set();

export function onSessionEnded(listener) {
  sessionEndedListeners.add(listener);
  return () => sessionEndedListeners.delete(listener);
}

// Forgets the session on this device and tells AuthProvider, once: when several requests are rejected at the
// same moment (a poll and a click), only the first still finds a session. Returns the error to throw.
function endSession() {
  if (loadSession()) {
    clearSession();
    sessionEndedListeners.forEach((listener) => listener());
  }
  return new ApiError(401, "session_ended", SESSION_ENDED_MESSAGE);
}

function send(path, options, token) {
  const headers = { "Content-Type": "application/json", ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`; // our API only: BASE_URL is fixed
  return trackedFetch(`${BASE_URL}${path}`, { ...options, headers });
}

const errorCode = async (res) => (await res.clone().json().catch(() => null))?.error?.code;

// The token for this call: none on the /auth/* calls themselves (sign-out passes its own header).
async function tokenFor(path) {
  if (path.startsWith("/auth/")) return null;
  try {
    return await getAccessToken(); // read before each call, so a renewed token is used
  } catch (err) {
    if (err.code === "session_ended") throw endSession(); // the refresh token was rejected
    throw err;
  }
}

export async function request(path, options = {}) {
  const token = await tokenFor(path);
  let res = await send(path, options, token);
  if (token && res.status === 401) {
    let fresh = null;
    if ((await errorCode(res)) === "expired_token") fresh = await refresh().catch(() => null);
    if (fresh) res = await send(path, options, fresh); // retry once
    if (res.status === 401) throw endSession(); // invalid_token, or still rejected: no retry, no loop
  }
  if (res.status === 204) return null;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const e = body?.error;
    if (!e) {
      // Not our standard error format, for example an HTML error page from a proxy.
      throw new ApiError(res.status, "unknown_error", GENERIC_ERROR);
    }
    if (e.code === "auth_unavailable") {
      // The user stays signed in; never retried without the token (the run would have no owner).
      throw new ApiError(res.status, e.code, AUTH_UNAVAILABLE_MESSAGE);
    }
    const details = (e.details ?? []).map((d) => ({ ...d, message: detailText(d?.message) }));
    const err = new ApiError(res.status, e.code ?? "unknown_error", errorText(e), details);
    // Seconds to wait on a 429: the Retry-After header (exposed by the backend's CORS), else 60 s.
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("Retry-After"));
      err.retryAfter = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.ceil(retryAfter) : DEFAULT_RETRY_AFTER_S;
    }
    throw err;
  }
  return body;
}
