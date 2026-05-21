@echo off
title Aion Mind — Web Dev

set PNPM=%APPDATA%\npm\pnpm.cmd

echo.
echo  ========================================
echo    Aion Mind — Starting Web App
echo  ========================================
echo.
echo  Open http://localhost:3000 in your browser
echo  Press Ctrl+C to stop
echo.

cd /d "D:\AION MIND\apps\web"
"%PNPM%" dev
pause
