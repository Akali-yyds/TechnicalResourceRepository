@echo off
setlocal

cd /d "%~dp0"
set "ROOT=%~dp0"

echo Starting Technical Resource Repository...
echo.

where corepack >nul 2>nul
if errorlevel 1 (
  echo [ERROR] corepack is not available. Please install Node.js with Corepack enabled.
  pause
  exit /b 1
)

where uv >nul 2>nul
if errorlevel 1 (
  echo [ERROR] uv is not available. Please install uv first.
  pause
  exit /b 1
)

start "TRR API" cmd /k "cd /d ""%ROOT%apps\api"" && uv sync && uv run uvicorn technical_resource_api.main:app --reload --app-dir src --host 127.0.0.1 --port 8000"
start "TRR Web" cmd /k "cd /d ""%ROOT%apps\web"" && corepack pnpm dev"

powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Sleep -Seconds 8; Start-Process 'http://localhost:3000'"

echo API and Web are starting in separate windows.
echo Your browser will open automatically in a few seconds.
echo.

endlocal
