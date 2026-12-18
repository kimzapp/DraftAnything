@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Can cai Node.js 24 tro len.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  echo Chua co ban build. Chay npm ci va npm run build truoc.
  pause
  exit /b 1
)
echo Mo http://127.0.0.1:4174 trong trinh duyet sau khi server san sang.
node server.mjs
pause
