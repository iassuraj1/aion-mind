@echo off
title Aion Mind — Desktop Dev

set PNPM=%APPDATA%\npm\pnpm.cmd
set ELECTRON=D:\AION MIND\node_modules\.pnpm\electron@33.4.11\node_modules\electron\dist\electron.exe
set APP_DIR=D:\AION MIND\apps\desktop

echo.
echo  ========================================
echo    Aion Mind — Starting Desktop App
echo  ========================================
echo.

:: Start Next.js renderer in a separate window (use full pnpm path)
echo  [1/2] Starting Next.js on http://localhost:3000 ...
start "Aion Mind - Next.js Renderer" cmd /k "cd /d D:\AION MIND\apps\web && "%PNPM%" dev"

:: Poll until Next.js health endpoint responds
echo  [2/2] Waiting for Next.js to be ready...
:wait
timeout /t 2 /nobreak >nul
powershell -Command "try { Invoke-WebRequest http://localhost:3000/api/health -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop | Out-Null; exit 0 } catch { exit 1 }" >nul 2>&1
if errorlevel 1 goto wait

echo.
echo  Ready! Launching Electron window...
echo.

set NODE_ENV=development
"%ELECTRON%" "%APP_DIR%"

echo.
echo  Electron closed.
pause
