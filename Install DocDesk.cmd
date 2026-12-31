@echo off
title DocDesk setup
set "HERE=%~dp0"
if not exist "%HERE%app\index.html" (
  echo.
  echo   DocDesk is still inside the ZIP file.
  echo   Right-click the ZIP, choose "Extract All", then run this again from the new folder.
  echo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%HERE%windows\install.ps1"
echo.
pause
