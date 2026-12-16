@echo off
setlocal
cd /d "%~dp0"
where docker >nul 2>nul
if errorlevel 1 (
  echo Please install Docker Desktop first, then run this file again.
  pause
  exit /b 1
)
docker info >nul 2>nul
if errorlevel 1 (
  echo Please open Docker Desktop and wait until it is ready.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0CAP_NHAT.ps1" -StartCheck
if errorlevel 3 (
  pause
  exit /b 1
)
echo Preparing Life Planner. The first build needs Internet and may take several minutes.
docker compose up -d --build
if errorlevel 1 (
  echo Could not start. Check Docker Desktop and whether ports 3000/3001 are already in use.
  pause
  exit /b 1
)
start "" "http://localhost:3000"
echo Life Planner is ready at http://localhost:3000
pause
