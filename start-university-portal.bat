@echo off
setlocal

set ROOT=%~dp0

echo Building frontend...
cd /d "%ROOT%frontend"
call npm run build
if errorlevel 1 goto :fail

echo Compiling backend...
cd /d "%ROOT%backend"
call npx tsc
if errorlevel 1 goto :fail

echo Starting portal on http://127.0.0.1:5001 ...
node dist\src\index.js
goto :eof

:fail
echo.
echo Failed to start the portal.
pause
exit /b 1
