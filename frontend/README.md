# Frontend

React 18 + Vite, TanStack Query (polling), Tailwind CSS, Recharts, MSW (mock API).
Language: plain JavaScript (JSX). Read `../MASTER.md` first.

## How to develop the frontend

The frontend talks to the real backend by default, so both run together. Windows PowerShell, from the
repository root.

First time only:

```powershell
cd backend
python -m venv .venv                                  # or: py -3.12 -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
copy .env.example .env
.venv\Scripts\python -m alembic upgrade head          # creates the tables (local SQLite file dev.db)
cd ..\frontend
copy .env.example .env
npm ci
cd ..
```

Every time:

```powershell
.\dev.ps1
```

It opens two windows: the backend at http://localhost:8000 (API docs at `/docs`) and the frontend at
http://localhost:5173. Saved changes reload by themselves. Stop: Ctrl+C in each window, or close them.

- Without `DATABASE_URL` and `SUPABASE_URL` in `backend/.env`, the backend uses the local SQLite file and
  sign-in is off (everyone is a guest). Run `alembic upgrade head` again after pulling a new migration.
- Offline without a backend: set `VITE_USE_MOCKS=true` in `frontend/.env` and run `npm run dev` here.

## Run it locally

Needs Node 22 (what CI uses; check with `node --version`). Newer Node versions work too, but their npm can
rewrite `package-lock.json`.

```bash
cd frontend
cp .env.example .env        # Windows: copy .env.example .env
npm ci                      # installs exactly package-lock.json (never rewrites it), like CI;
                            # also creates public/mockServiceWorker.js (postinstall)
npm run dev                 # http://localhost:5173 ; stop it with Ctrl+C
```

Use `npm install <package>` only to add a dependency (with the integration engineer's approval), never for setup.

With `VITE_USE_MOCKS=false` (default) the app uses the real backend at `VITE_API_URL`.
Set it to `true` to run against the mock API, no backend needed.

If `public/mockServiceWorker.js` is missing after install, run `npx msw init public/ --save`.

## Check your work (before every pull request)

```bash
npm test         # node --test: the builders of a run started from a recommendation
npm run build
```
Then click through the pages in the browser. Layout target: desktop, usable on a tablet.

## Layout

| Path | Purpose |
|---|---|
| `src/api/` | the only place that calls the backend (`client.js`, `runs.js`) |
| `src/mocks/` | MSW handlers built from `../contracts/examples` |
| `src/hooks/` | data hooks (`useRun` polls until the run is finished) |
| `src/pages/` | one file per screen |
| `src/components/` | reusable pieces (diagram, charts, cards) |

The API shapes are defined in `../contracts/` (JSON schemas and examples). Do not invent fields.
