@echo off
chcp 65001 >nul
title Create MoneyLust Local Desktop Shortcut
echo ===================================================
echo   Creating "MoneyLust (Local)" Desktop Shortcut...
echo ===================================================

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "$ws = New-Object -ComObject WScript.Shell;" ^
  "$desktop = [Environment]::GetFolderPath('Desktop');" ^
  "$tmpLnk = Join-Path '%~dp0' 'MoneyLust (Local).lnk';" ^
  "$destLnk = Join-Path $desktop 'MoneyLust (Local).lnk';" ^
  "$sc = $ws.CreateShortcut($tmpLnk);" ^
  "$sc.TargetPath = '%~dp0run.bat';" ^
  "$sc.WorkingDirectory = '%~dp0';" ^
  "$sc.IconLocation = '%~dp0public\favicon.ico,0';" ^
  "$sc.Description = 'MoneyLust Local (Webull MQTT Real-Time Bot)';" ^
  "$sc.WindowStyle = 7;" ^
  "$sc.Save();" ^
  "Move-Item -LiteralPath $tmpLnk -Destination $destLnk -Force;" ^
  "Write-Host ('[OK] Created: ' + $destLnk)"

echo.
pause
