@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo === PsychConsultNote Auto Release ===
echo Before running: edit version and releaseNotes in package.json
echo.
node scripts/auto-publish.js
echo.
pause
