@echo off
chcp 65001 >nul
title MoneyLust Local Launcher (MQTT Real-Time)
echo ===================================================
echo   MoneyLust Local Server (Webull MQTT Real-Time)
echo ===================================================
cd /d "%~dp0"

:: Check if port 9999 is already listening
netstat -ano | findstr ":9999 " | findstr "LISTENING" >nul
if %errorlevel%==0 (
  echo [OK] MoneyLust Local is already running on port 9999!
  start "" "http://localhost:9999/bot"
  timeout /t 2 /nobreak >nul
  exit
)

echo Starting MoneyLust Local Dev Server (port 9999)...
start "MoneyLust Local Server" /min cmd /c "yarn dev || npm run dev"

echo Waiting for server to spin up...
timeout /t 3 /nobreak >nul

echo Opening MoneyLust Local in browser...
start "" "http://localhost:9999/bot"

echo ===================================================
echo   MoneyLust Local is ready! (http://localhost:9999)
echo ===================================================
timeout /t 2 /nobreak >nul
exit
