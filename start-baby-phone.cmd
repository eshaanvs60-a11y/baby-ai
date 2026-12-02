@echo off
title Digital Baby - phones and tablets
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is needed for the phone version. Install it from https://nodejs.org and try again.
  pause
  exit /b
)
node "%~dp0baby-server.js"
pause
