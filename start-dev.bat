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

echo Cleaning existing dev processes on ports 3000 and 8000...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ports = @(3000,8000); $listeners = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $ports -contains $_.LocalPort }; $processIds = $listeners | Select-Object -ExpandProperty OwningProcess -Unique; foreach ($procId in $processIds) { try { Stop-Process -Id $procId -Force -ErrorAction Stop } catch {} }"
timeout /t 2 /nobreak >nul

start "TRR API" cmd /k "cd /d ""%ROOT%apps\api"" && uv sync && uv run uvicorn technical_resource_api.main:app --reload --app-dir src --host 127.0.0.1 --port 8000"
start "TRR Web" cmd /k "cd /d ""%ROOT%apps\web"" && corepack pnpm dev"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$deadline = (Get-Date).AddSeconds(90); do { try { $response = Invoke-WebRequest -Uri 'http://127.0.0.1:3000' -UseBasicParsing -TimeoutSec 3; if ($response.StatusCode -ge 200) { Start-Process 'http://127.0.0.1:3000'; exit 0 } } catch {}; Start-Sleep -Seconds 2 } while ((Get-Date) -lt $deadline); Write-Host '[WARN] Web app did not become ready within 90 seconds. Open http://127.0.0.1:3000 manually once Next.js finishes compiling.'"

echo API and Web are starting in separate windows.
echo Your browser will open automatically in a few seconds.
echo.

endlocal
