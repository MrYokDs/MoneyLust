@echo off
chcp 65001 >nul
title Create MoneyLust Local Desktop Shortcut
echo ===================================================
echo   Creating "MoneyLust (Local)" Desktop Shortcut...
echo ===================================================

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $desktop = [Environment]::GetFolderPath('Desktop'); $lnkPath = Join-Path $desktop 'MoneyLust (Local).lnk'; $sc = $ws.CreateShortcut($lnkPath); $sc.TargetPath = '%~dp0run.bat'; $sc.WorkingDirectory = '%~dp0'; $sc.IconLocation = '%~dp0public\favicon.ico,0'; $sc.Description = 'MoneyLust Local (Webull MQTT Real-Time Bot)'; $sc.WindowStyle = 7; $sc.Save(); Write-Host ('Created: ' + $lnkPath)"

echo.
echo [DONE] Shortcut "MoneyLust (Local)" created on your Desktop!
pause
