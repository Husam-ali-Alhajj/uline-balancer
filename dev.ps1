# Starts the backend and the frontend for local development, each in its own window.
# First-time setup: frontend/README.md, "How to develop the frontend". Run from the repository root: .\dev.ps1
$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$python = Join-Path $backend '.venv\Scripts\python.exe'

$missing = @()
if (-not (Test-Path $python)) { $missing += 'backend\.venv (python -m venv .venv, then pip install -r requirements-dev.txt)' }
if (-not (Test-Path (Join-Path $frontend 'node_modules'))) { $missing += 'frontend\node_modules (npm ci)' }
if ($missing) {
    Write-Host 'The first-time setup is not finished (frontend/README.md). Missing:' -ForegroundColor Red
    $missing | ForEach-Object { Write-Host "  - $_" }
    exit 1
}
foreach ($envFile in 'backend\.env', 'frontend\.env') {
    if (-not (Test-Path (Join-Path $root $envFile))) {
        Write-Host "Note: $envFile is missing, so the defaults are used (copy .env.example .env to change them)." -ForegroundColor Yellow
    }
}

# RUN_EXECUTOR set here wins over backend/.env (load_dotenv never overrides a variable that is already set).
$backendCmd = "`$host.UI.RawUI.WindowTitle = 'U-Line backend :8000'; `$env:RUN_EXECUTOR = 'process'; " +
    "& '$python' -m uvicorn app.main:app --reload --port 8000"
# --strictPort: stop instead of moving to 5174, which the backend's CORS setting would refuse.
$frontendCmd = "`$host.UI.RawUI.WindowTitle = 'U-Line frontend :5173'; npm run dev -- --strictPort"

$b = Start-Process powershell -WorkingDirectory $backend -ArgumentList '-NoExit', '-NoProfile', '-Command', $backendCmd -PassThru
$f = Start-Process powershell -WorkingDirectory $frontend -ArgumentList '-NoExit', '-NoProfile', '-Command', $frontendCmd -PassThru

Write-Host ''
Write-Host 'Started in two new windows:' -ForegroundColor Green
Write-Host '  Backend:  http://localhost:8000   (API docs: http://localhost:8000/docs)'
Write-Host '  Frontend: http://localhost:5173'
Write-Host "Stop: Ctrl+C in each window, or close them (window process ids: backend $($b.Id), frontend $($f.Id))."
