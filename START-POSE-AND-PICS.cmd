@echo off
setlocal
cd /d "%~dp0"
echo Pose and Pics - XAMPP local startup
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup-local.ps1"
if errorlevel 1 (
  echo.
  echo Setup failed. Read the message above and try again.
  pause
  exit /b 1
)
echo Starting backend and frontend in separate windows...
start "Pose and Pics - Backend" /D "%~dp0" cmd /k "npm run dev:backend"
start "Pose and Pics - Frontend" /D "%~dp0" cmd /k "npm run dev:frontend"
echo Open the Wi-Fi URL printed by the frontend terminal.
endlocal
