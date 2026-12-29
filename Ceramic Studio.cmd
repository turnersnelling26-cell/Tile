@echo off
rem Double-click to start Ceramic Studio and open it in your browser. It runs only on this PC.
title Ceramic Studio
where node >nul 2>nul || (echo Ceramic Studio needs Node.js 24 or newer. Get it from https://nodejs.org, then double-click again. & pause & exit /b 1)
if not exist "%~dp0app\node_modules\vite" (
  echo Setting up Ceramic Studio. This happens once and takes a minute.
  call npm ci --prefix "%~dp0app" || (echo The setup did not finish. Check the internet connection and try again. & pause & exit /b 1)
)
node "%~dp0app\server\launch.ts" %*
if errorlevel 1 pause
