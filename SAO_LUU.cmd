@echo off
setlocal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0CAP_NHAT.ps1" -BackupOnly
set "PLANNER_RESULT=%ERRORLEVEL%"
pause
exit /b %PLANNER_RESULT%
