@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 20+ first & pause & exit /b 1)
if not exist node_modules\express (
  call npm ci
  if errorlevel 1 (pause & exit /b 1)
)
call npm start
pause
