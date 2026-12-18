// Sign-in through our own API (docs/FRONTEND_AUTH.md). The frontend never calls Supabase.
// The session is kept in localStorage, so it survives a reload and is shared by the tabs of this browser.
import { ApiError, SESSION_ENDED_MESSAGE, request } from "./client.js";

export const SESSION_KEY = "uline.session";
const REFRESH_BEFORE_MS = 60_000; // refresh when the access token expires within 60 s

// Same-tab listeners; other tabs see the change through the browser's "storage" event (AuthProvider).
const listeners = new Set();

export function onSessionChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function loadSession() {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY));
    return session?.access_token ? session : null;
  } catch {
    return null; // missing or unreadable: a guest
  }
}

function saveSession(body) {
  const session = {
    access_token: body.access_token,
    refresh_token: body.refresh_token,
    expires_at: Date.now() + body.expires_in * 1000,
    user: body.user,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  listeners.forEach((listener) => listener());
  return session;
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  listeners.forEach((listener) => listener());
}

const post = (path, body, headers) => request(path, { method: "POST", body: JSON.stringify(body ?? {}), headers });

export const getAuthConfig = () => request("/auth/config"); // -> { enabled }

export async function signIn(email, password) {
  return saveSession(await post("/auth/sign-in", { email, password })).user;
}

// One refresh at a time: requests that need a new token at the same moment share it.
let refreshing = null;

// Returns the new access token, or null when the refresh token was rejected (the session is over).
// A network or server failure throws, and the session is kept.
export function refresh() {
  refreshing ??= (async () => {
    const session = loadSession();
    if (!session?.refresh_token) return null;
    try {
      return saveSession(await post("/auth/refresh", { refresh_token: session.refresh_token })).access_token;
    } catch (err) {
      if (err.status === 401) return null;
      throw err;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function signOut() {
  const session = loadSession();
  clearSession();
  if (!session) return;
  // Best effort: the session is already forgotten here whatever the server answers.
  await post("/auth/sign-out", null, { Authorization: `Bearer ${session.access_token}` }).catch(() => {});
}

// The token for the next call to our API: null for a guest. Refreshes first when it expires within 60 s.
// Throws ApiError "session_ended" when the refresh token was rejected.
export async function getAccessToken() {
  const session = loadSession();
  if (!session) return null;
  if (session.expires_at - Date.now() > REFRESH_BEFORE_MS) return session.access_token;
  let fresh;
  try {
    fresh = await refresh();
  } catch {
    return session.access_token; // cannot refresh now: try the old token; a 401 is handled in client.js
  }
  if (!fresh) throw new ApiError(401, "session_ended", SESSION_ENDED_MESSAGE);
  return fresh;
}
