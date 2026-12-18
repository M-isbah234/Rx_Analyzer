# Convenience launcher for Rx Reader (Backend + Frontend on localhost)
# Uses the shared virtualenv at C:\Users\AAMIR SHAMSI\Agentic_Ai\.venv

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$VenvPython = "C:\Users\AAMIR SHAMSI\Agentic_Ai\.venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Error "Shared Python venv not found at: $VenvPython"
    exit 1
}

Write-Host "Starting Rx Reader Backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\backend'; & '$VenvPython' -m uvicorn main:app --reload --host 127.0.0.1 --port 8000"

Write-Host "Starting Rx Reader Frontend on http://localhost:3000 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\frontend'; npm run dev"

Write-Host "Both servers launched! Open http://localhost:3000" -ForegroundColor Yellow
