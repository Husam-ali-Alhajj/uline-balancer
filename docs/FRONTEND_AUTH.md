# Frontend sign-in

How the frontend signs users in with Supabase Auth and calls our API with their token. Background: MASTER.md
section 6 ("Users and guests") and `docs/DECISIONS.md` ("User accounts design"). Error codes:
`contracts/README.md` ("Error codes").

The frontend's only Supabase call is sign-in. Runs are always read and written through our API (`src/api/`).

## 1. Environment variables

In `frontend/.env` (never committed), next to `VITE_API_URL`:

| Variable | Value | Where to find it |
|---|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co`, the base address only, with nothing after `.supabase.co` | Supabase dashboard, the project's URL; the same value as `SUPABASE_URL` in `backend/.env` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | Supabase dashboard, Project settings > API keys, the publishable key |

- Every `VITE_` variable is copied into the built JavaScript, so anyone can read it. That is fine for these two:
  the publishable key is meant to be public, and row level security keeps it away from every table.
- The **secret key** (`sb_secret_...`, or the older `service_role` key) never goes into the frontend: not in
  `.env`, code, comments or screenshots. The frontend has no use for it.
- When either variable is missing, sign-in is off and every visitor is a guest.

The Supabase JS client is the package `@supabase/supabase-js`. It is not installed yet. It is approved
(`docs/DECISIONS.md`, "Supabase JS client"): pin one exact version, commit the lock file, and run `npm audit` afterwards.

## 2. Sign-in and sign-out (email and password)

- Sign-in: `supabase.auth.signInWithPassword({ email, password })`. On success the client keeps the session
  (access token and refresh token) and renews the access token before it expires.
- Sign-out: `supabase.auth.signOut()`.
- The current token: `supabase.auth.getSession()` returns the session; its `access_token` is what our API needs.
  Read it before each API call instead of keeping a copy, so a renewed token is always used.
- `supabase.auth.onAuthStateChange(...)` reports sign-in, sign-out and token renewal, for updating the page
  (for example to show or hide the run history).

## 3. Sending the token

- Every call to **our API** sends `Authorization: Bearer <access_token>` when a user is signed in, and no
  `Authorization` header for a guest.
- The token goes **only to our API** (`VITE_API_URL`). It is added inside `src/api/client.js`, the only place
  that calls `fetch`, and never in a global fetch wrapper that would also send it to other sites.
- The token is never logged, put in a URL, or shown on the page.
- The backend accepts the `Authorization` header only from the origins in its `ALLOWED_ORIGINS` (CORS).

## 4. Auth errors from our API

All errors use the standard format `{"error": {"code", "message", "details"}}`.

| Status and code | Meaning | Frontend behaviour |
|---|---|---|
| 401 `expired_token` | The access token expired | Refresh the session (`supabase.auth.refreshSession()`) and retry the request **once**. If the refresh fails or the retry fails again, sign out and ask the user to sign in |
| 401 `invalid_token` | The token failed a check (signature, issuer, malformed, sign-in off on the server) | Sign out and ask the user to sign in again. No retry |
| 503 `auth_unavailable` | The backend could not reach Supabase to check the token | Show a short message ("Sign-in cannot be checked right now, try again shortly"). Keep the user signed in. Do **not** retry without the token: a run created that way would have no owner. Guests (no token) are not affected and keep working |

A rejected token is never treated as a guest by the backend: the request fails and nothing is created.

## 5. Guests

A visitor who is not signed in uses the app as a guest:

- `POST /runs` works; the run has no owner.
- `GET /runs/{id}` works for anyone who has the id (keep it in the page URL so the run can be reopened).
- `GET /runs` returns `[]`: guests have no history, so the history view is hidden for them.
- `DELETE /runs/{id}` returns 404 `not_found` for every guest run: hide the delete button for guests.
- A signed-in user sees and deletes only their own runs; someone else's run answers 404, the same as a run that
  does not exist.

## 6. Example in the `src/api/` pattern

`src/api/auth.js` (new) holds the Supabase client and sign-in:

```js
// Sign-in only. Runs never go to Supabase; they go through our API (client.js).
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY; // publishable key only, never the secret key

export const supabase = url && key ? createClient(url, key) : null; // null: sign-in off, everyone is a guest

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
}

export const signOut = () => supabase?.auth.signOut();

export async function accessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function refreshedToken() {
  const { data, error } = await supabase.auth.refreshSession();
  return error ? null : data.session?.access_token ?? null;
}
```

`src/api/client.js` adds the token to our API calls and handles the auth errors (the rest of the file stays):

```js
import { accessToken, refreshedToken, signOut } from "./auth.js";

function send(path, options, token) {
  const headers = { "Content-Type": "application/json", ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`; // our API only: BASE_URL is fixed
  return fetch(`${BASE_URL}${path}`, { ...options, headers });
}

const errorCode = async (res) => (await res.clone().json().catch(() => null))?.error?.code;

export async function request(path, options = {}) {
  const token = await accessToken();
  let res = await send(path, options, token);
  if (token && res.status === 401) {
    const code = await errorCode(res);
    const fresh = code === "expired_token" ? await refreshedToken() : null;
    if (fresh) res = await send(path, options, fresh); // retry once
    if (res.status === 401) await signOut(); // invalid token, or still rejected after the refresh
  }
  if (res.status === 204) return null;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const e = body?.error;
    throw new ApiError(res.status, e?.code ?? "unknown_error", e?.message ?? res.statusText, e?.details ?? []);
  }
  return body;
}
```

`src/api/runs.js` does not change: every function already goes through `request`, so each call carries the token
when a user is signed in. A 503 `auth_unavailable` reaches the page as an `ApiError` with that code, and the page
shows the message from section 4.
