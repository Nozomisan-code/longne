@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Chua cai Node.js. Hay tai ban LTS tai https://nodejs.org, cai xong roi chay lai file nay.
  pause
  exit /b 1
)
echo Dang chay game tai http://localhost:3000
echo Dong cua so nay de tat game.
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"
node server.js
pause
