# Frontend

React 18 + Vite, TanStack Query (polling), Tailwind CSS, Recharts, MSW (mock API).
Language: plain JavaScript (JSX). Read `../MASTER.md` first.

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

With `VITE_USE_MOCKS=true` (default) the app runs against the mock API, no backend needed.
Set it to `false` to use the real backend at `VITE_API_URL`.

If `public/mockServiceWorker.js` is missing after install, run `npx msw init public/ --save`.

## Check your work (before every pull request)

```bash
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
