@echo off
setlocal
cd /d "%~dp0"
docker compose stop
echo Stopped. Your data is kept for the next start.
pause
