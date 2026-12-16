@echo off
setlocal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0KHOI_PHUC.ps1" %*
set "PLANNER_RESULT=%ERRORLEVEL%"
pause
exit /b %PLANNER_RESULT%
