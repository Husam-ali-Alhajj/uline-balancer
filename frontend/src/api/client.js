// The ONLY place that calls fetch. Everything else goes through src/api/runs.js.
// The frontend never talks to Supabase directly (see MASTER.md).
const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

// A request waiting longer than this counts as slow (the free backend may be waking up).
const SLOW_AFTER_MS = 3000;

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
    throw new ApiError(0, "network_error", "Backend not reachable. Is the server running?");
  } finally {
    clearTimeout(timer);
    if (slow) setSlowCount(slowCount - 1);
  }
}

export async function request(path, options = {}) {
  const res = await trackedFetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (res.status === 204) return null;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const e = body?.error;
    if (!e) {
      // Not our standard error format, for example an HTML error page from a proxy.
      const reason = res.statusText ? ` ${res.statusText}` : "";
      throw new ApiError(res.status, "unknown_error", `Unexpected server response (HTTP ${res.status}${reason}).`);
    }
    throw new ApiError(res.status, e.code ?? "unknown_error", e.message ?? res.statusText, e.details ?? []);
  }
  return body;
}
