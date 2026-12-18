# Frontend sign-in

How the frontend signs users in. **The frontend calls only our API; it never calls Supabase.** The backend talks
to Supabase Auth with the publishable key. Endpoints and error codes: `contracts/README.md` ("Sign-in endpoints",
"Error codes"). Background: MASTER.md section 6, "Users and guests".

## 1. Settings

- Frontend: only `VITE_API_URL`. No Supabase address or key in `frontend/`.
- Backend (`backend/.env`): `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Sign-in is on only when both are set;
  the server refuses to start with a secret key. `GET /auth/config` tells the frontend: `{"enabled": true|false}`.
  When it is false, hide Sign in: everyone is a guest.

## 2. Sign-in, refresh and sign-out

| Action | Call | Then |
|---|---|---|
| Sign in | `POST /auth/sign-in {email, password}` | store the session; 401 `invalid_credentials`: "Wrong email or password" |
| Renew | `POST /auth/refresh {refresh_token}` | store the new session (the refresh token changes every time) |
| Sign out | `POST /auth/sign-out` with the access token | forget the session whatever the answer (always 204) |

The session (`access_token`, `refresh_token`, `expires_in`, `user: {id, email}`) is stored in `localStorage`, so it
survives a reload. Keep the expiry time (now + `expires_in`) with it. All of this lives in `src/api/` like every
other API call.

## 3. Sending the token

- Every call to our API sends `Authorization: Bearer <access_token>` when a user is signed in, and no header for a guest.
- It is added only in `src/api/client.js`, the only place that calls `fetch`; `BASE_URL` is fixed, so the token
  never goes anywhere else.
- Read the stored token before each call. If it expires within a minute, refresh first.
- Never log the token, put it in a URL or show it on the page.

## 4. Auth errors from our API

| Status and code | Frontend behaviour |
|---|---|
| 401 `expired_token` | `POST /auth/refresh` and retry the request **once**. If the refresh or the retry fails, handle it as `invalid_token` |
| 401 `invalid_token` | Forget the session, go to the sign-in page, show "Your session ended. Sign in again." No retry |
| 503 `auth_unavailable` | "Sign-in cannot be checked right now, try again shortly." Stay signed in. Never retry without the token: the run would have no owner |
| 503 `sign_in_disabled` | Sign-in is off on the server: hide Sign in |
| 429 `rate_limited` | "Too many sign-in attempts. Try again in a minute." |

A rejected token is never treated as a guest by the backend: the request fails and nothing is created.

## 5. Guests

- `POST /runs` works; the run has no owner.
- `GET /runs/{id}` works for anyone with the id (keep it in the page URL).
- `GET /runs` returns `[]`: hide the history for guests.
- `DELETE /runs/{id}` returns 404 for every guest run: hide the delete button for guests.
- A signed-in user sees and deletes only their own runs; someone else's run answers 404.
