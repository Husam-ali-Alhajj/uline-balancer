# Demo checklist

For the person running the demo. The backend runs on Render's free plan (`docs/DEPLOYMENT.md`); the frontend runs
on the presenter's laptop and talks to it (the backend allows `http://localhost:5173`).

Backend address: `https://uline-balancer-api.onrender.com`

## 1. Before the demo

- [ ] **A day before:** check that the Supabase project is not paused (see section 5). A paused project is the one
      problem that cannot be fixed in a minute.
- [ ] **2 minutes before:** open `https://uline-balancer-api.onrender.com/health` in a browser and wait until it
      shows `{"status":"ok"}`. The free service sleeps after 15 minutes without requests; waking it takes about
      30 s (measured 28 to 34 s, once more than 90 s). Opening `/health` also starts the GA worker, so the first
      calculation is fast afterwards.
- [ ] **Then run the smoke test** (from `backend/`, with the virtual environment active):

      python scripts/smoke_test.py https://uline-balancer-api.onrender.com

      Every line must say PASS, and it ends with "0 failed". It creates one guest run and prints its id at the
      end: delete it in the database after the demo (the API cannot delete guest runs).
      To check sign-in too, add `--sign-in`: it asks for the Supabase URL, the publishable key, a test user's
      email and password, runs 11 checks as that user and deletes its run at the end (nothing to clean up).
- [ ] **Start the frontend** against the live backend: in `frontend/.env` set `VITE_USE_MOCKS=false` and
      `VITE_API_URL=https://uline-balancer-api.onrender.com`, then `npm run dev` and open `http://localhost:5173`.
      The page header must say "live API", not "mock API".
- [ ] Keep the example files from section 2 open, ready to copy.

## 2. Example inputs to show

All in `contracts/examples/`. The figures are the app's real results (default settings, seed 42).

| File | What it shows | Result |
|---|---|---|
| `six_task_input.json` | The worked example: 6 tasks A to F, 480 min, 60 per day | C = 8 min, 3 stations (= the minimum), efficiency 95.8%, smoothness index 1.0 |
| `six_task_with_breaks_input.json` | The same tasks with 40 min of breaks: less available time, shorter cycle time | C = 7.33 min, 4 stations, efficiency 78.4%. One station more than without breaks |
| `eight_task_input.json` | The IE formulas document's example (section 8) | C = 10 min, 4 stations, efficiency 97.5%, smoothness index 1.0: the same as the document |

To show validation, change one task's time to `0` and a predecessor to a name that does not exist: the backend
returns every problem at once, each with its field (`contracts/README.md`, "Validation error paths"). Whether the
form shows them next to the fields depends on the frontend's state at demo time; check it during the rehearsal.
Without the form, show the same thing in the backend's API page, `/docs` (POST /validate, "Try it out").

## 3. What to say about the cold start

If the first request takes about half a minute: "The backend runs on a free hosting plan, which puts the server to
sleep after 15 minutes without use. The first request wakes it up, which takes about 30 seconds. On a paid plan
or our own server it would always be awake. Once it is awake, a 6-task calculation takes under a second."
Measured: 0.9 s for the 6-task example right after a cold start (`docs/DEPLOYMENT.md`).

## 4. Local fallback (if Render is down or too slow)

Run everything on the laptop. Two PowerShell windows, from the repository folder.

Backend (window 1). The two `$env:` lines make it use a local SQLite file instead of Supabase and turn sign-in off,
so it works even with no internet:

    cd backend
    .venv\Scripts\activate
    $env:DATABASE_URL = "sqlite:///./demo.db"
    $env:SUPABASE_URL = ""
    alembic upgrade head
    uvicorn app.main:app

Check it: open `http://localhost:8000/health` (`{"status":"ok"}`), then
`python scripts/smoke_test.py http://localhost:8000` in another window with the environment active.

Frontend (window 2): in `frontend/.env` set `VITE_USE_MOCKS=false` and `VITE_API_URL=http://localhost:8000`, then

    cd frontend
    npm run dev

and open `http://localhost:5173`. Last resort without any backend: set `VITE_USE_MOCKS=true` and restart
`npm run dev`; the page then says "mock API" and shows the 6-task example's result for every input.

Saved runs and sign-in are not available in this fallback (local database, sign-in off). Say so if asked.

## 5. If Supabase is paused

- **How you notice:** `/health` answers, but creating or opening a run fails with a server error, and the smoke
  test fails on "POST /runs".
- **Fix (a few minutes, not instant):** open the project in the Supabase dashboard, click **Restore project**,
  wait until it shows as active, then restart the backend on Render (**Manual Deploy → Restart service**) so it
  opens fresh database connections. Run the smoke test again. Details: `docs/DEPLOYMENT.md`, "Restore a paused
  Supabase project".
- **If there is no time:** use the local fallback (section 4); it does not need Supabase.

## 6. Optional: keep the backend awake during the demo

Render's free plan page (render.com/docs/free, read on 2026-12-09) does not mention keep-alive pings, and states
no limit on incoming requests. A service that is awake uses the workspace's 750 free instance hours per month;
a 2-hour demo window costs about 2 of them. So a ping limited to the demo window is within the stated terms.
**Not set up.** If wanted, run this on the presenter's laptop in its own PowerShell window shortly before the demo.
It requests `/health` every 10 minutes (less than the 15-minute sleep timer) and stops by itself after 2 hours:

    $end = (Get-Date).AddHours(2)
    while ((Get-Date) -lt $end) {
        try {
            Invoke-RestMethod "https://uline-balancer-api.onrender.com/health" -TimeoutSec 120 | Out-Null
            "$(Get-Date -Format T) awake"
        } catch {
            "$(Get-Date -Format T) no answer: $($_.Exception.Message)"
        }
        Start-Sleep -Seconds 600
    }

**To turn it off:** press Ctrl+C in that window, or close the window. Nothing runs on Render or anywhere else, so
there is nothing else to undo. Do not leave it running all month: that would use almost all 750 free hours.
