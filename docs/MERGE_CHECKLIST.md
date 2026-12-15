# Merge checklist

For the integration engineer. Follow it every time a track branch (`Frontend` or `AI`) is merged into `main`
(CONTRIBUTING.md, "integration routine"). Every command runs from the repository root unless a step says otherwise.
In the commands, `<branch>` is `Frontend` or `AI`.

## 1. Fetch and run the path guard

```
git fetch
```

The guard lists every file the merge would change outside the track's folder (MASTER.md section 2).
**It must print nothing.** It compares `main` with the branch from their common ancestor (`...`), so it shows only
what the merge would actually bring in.

Allowed paths:

- `Frontend`: `frontend/`
- `AI`: `backend/app/ml/`, `backend/ml_training/`, and the AI test files `backend/tests/test_ml_*`.
  A change to any other test file (for example `backend/tests/test_ga_random_instances.py`, a GA test) is flagged
  on purpose: review and approve it by name.

Bash:

```bash
git diff --name-only origin/main...origin/Frontend | grep -v '^frontend/'
git diff --name-only origin/main...origin/AI | grep -v -E '^(backend/app/ml/|backend/ml_training/|backend/tests/test_ml_)'
```

PowerShell:

```powershell
git diff --name-only origin/main...origin/Frontend | Select-String -NotMatch -Pattern '^frontend/'
git diff --name-only origin/main...origin/AI | Select-String -NotMatch -Pattern '^(backend/app/ml/|backend/ml_training/|backend/tests/test_ml_)'
```

Then the **history check**. The guard above sees only the end result, so a change outside the folder that a later
commit reverted does not show there. This lists every such file touched in any commit of the branch. It may print
something; read each commit it points to and make sure the change is really gone:

```bash
git log --no-merges --format= --name-only origin/main..origin/Frontend | grep -v -E '^frontend/|^$' | sort -u
```

```powershell
git log --no-merges --format= --name-only origin/main..origin/Frontend | Select-String -NotMatch -Pattern '^frontend/|^$' | ForEach-Object Line | Sort-Object -Unique
```

(For `AI`, use `origin/AI` and the AI pattern from above.) To see which commits touched a file:
`git log --no-merges --oneline origin/main..origin/<branch> -- <file>`.

## 2. Protected files

These must not change unless the integration engineer approved the change beforehand (AI_RULES.md section 2).
**Must print nothing** (or only approved files):

```
git diff --name-only origin/main...origin/<branch> -- backend/app/config.py contracts/ backend/alembic/versions/ "backend/requirements*.txt" frontend/package.json frontend/package-lock.json
```

The command is the same in bash and PowerShell. If a migration is listed, it must be a new file, never an edit to one
that is already merged. If a contract file is listed, the schema, the Pydantic model, the example and the mock must
change together (MASTER.md section 7).

## 3. Trial merge and checks

Make the trial merge in a throwaway branch so `main` is not touched until everything passes:

```
git checkout main
git pull
git checkout -b merge-check
git merge --no-ff origin/<branch>
```

If git reports a conflict, resolve it here (the integration engineer resolves conflicts, CONTRIBUTING.md).
Then, in `backend/` with the virtual environment active:

```
ruff check .
pytest -m "not slow"
pytest
```

`pytest -m "not slow"` is the quick pass; run the full `pytest` once before merging, as CI does.
Then in `frontend/`:

```
npm ci
npm run build
```

All must pass. Record the result lines (for example `1093 passed`) in the merge commit message or the pull request.

## 4. Frontend only: click through the app

Run the trial-merge branch locally against a local backend:

1. `backend/`: `uvicorn app.main:app --reload`
2. `frontend/.env`: `VITE_USE_MOCKS=false`, `VITE_API_URL=http://localhost:8000`; then `npm run dev` and open
   `http://localhost:5173`. The header must say "live API".
3. Click through the acceptance list in `docs/ACCEPTANCE.md`.

Any failure stops the merge: report it to Track B and do not merge.

## 5. Merge, CI, sync back

When steps 1 to 4 pass:

```
git checkout main
git merge --no-ff origin/<branch>
git push origin main
git branch -D merge-check
```

Wait until CI on `main` is green (GitHub, Actions tab). If it fails, fix `main` before anything else.

Then merge `main` back into the track branch, so the teammate works on top of the latest code:

```
git checkout <branch>
git pull
git merge main
git push origin <branch>
git checkout main
```

Wait for CI on the track branch, then tell the teammate to "Sync Changes" before their next session.
Add the merge to `docs/DECISIONS.md` if it closes an open item.
