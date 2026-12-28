@echo off
title Lootsmith
cd /d "%~dp0"
where node >nul 2>nul || (echo Lootsmith needs Node.js. Get it free at https://nodejs.org & pause & exit /b 1)
set MISSING=
for %%m in (electron uiohook-napi electron-updater) do if not exist node_modules\%%m\package.json set MISSING=1
if defined MISSING (
  echo Downloading the Lootsmith desktop app parts. This takes a minute...
  call npm install --no-audit --no-fund
)
if not exist node_modules\electron\dist\electron.exe (
  rem newer npm versions skip Electron's download step, so fetch the app files directly
  if exist node_modules\electron\install.js node node_modules\electron\install.js
)
if exist node_modules\electron\dist\electron.exe (
  rem The desktop app: main window, market, and the in-game price check overlay (Ctrl+D).
  start "" node_modules\electron\dist\electron.exe .
) else (
  echo The desktop app parts could not be installed, so Lootsmith opens in your browser instead.
  echo The in-game overlay needs the desktop app: run Launch.bat again when you are online.
  start "Lootsmith server" /min node server.js
  timeout /t 6 >nul
)
