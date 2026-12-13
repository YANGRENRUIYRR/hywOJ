@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

REM Start only: dependencies and build outputs are produced once by install.cmd.
REM Use --build / -b to rebuild web/dist after a git pull without reinstalling deps.

REM ---------- Node.js 22 ----------
if exist "%~dp0.node\node.exe" (
  set "PATH=%~dp0.node;%PATH%"
) else (
  where node >nul 2>&1
  if errorlevel 1 (
    echo [hywOJ] ¦Ä??? Node.js?????????? install.cmd
    pause & exit /b 1
  )
  for /f "tokens=1 delims=v." %%a in ('node -v') do set "NODE_MAJOR=%%a"
  if not "!NODE_MAJOR!"=="22" (
    echo [hywOJ] ??? Node.js 22 LTS?????? !NODE_MAJOR!???????? install.cmd ?????????? Node 22??
    pause & exit /b 1
  )
)

set "DO_BUILD=0"
for %%a in (%*) do (
  if /i "%%a"=="--build" set "DO_BUILD=1"
  if /i "%%a"=="-b" set "DO_BUILD=1"
)

REM ---------- Preflight ----------
if not defined HYWOJ_PORT set "HYWOJ_PORT=8000"
set "PORT_IN_USE="
for /f "tokens=*" %%p in ('netstat -ano ^| findstr /r /c:"LISTENING" ^| findstr /r /c:":!HYWOJ_PORT! "') do set "PORT_IN_USE=1"
if defined PORT_IN_USE (
  echo [hywOJ] ??? !HYWOJ_PORT! ?????????????????????§³?
  echo [hywOJ] ?????? http://127.0.0.1:!HYWOJ_PORT!/ ????????????????????? HYWOJ_PORT ???????
  pause & exit /b 1
)
if not exist "%~dp0server\node_modules\better-sqlite3\build\Release\better_sqlite3.node" (
  echo [hywOJ] ???????¦Ä?????????????? install.cmd
  pause & exit /b 1
)
if not exist "%~dp0web\dist\index.html" (
  if "!DO_BUILD!"=="0" (
    echo [hywOJ] ?????¦Ä?????????????? install.cmd???????? start.cmd --build
    pause & exit /b 1
  )
)

if "!DO_BUILD!"=="1" (
  echo [hywOJ] ???1???????
  pushd "%~dp0web"
  call npm run build
  if errorlevel 1 ( popd & echo [hywOJ] ????????? & pause & exit /b 1 )
  popd
)

REM ---------- Runtime environment ----------
set "HYWOJ_PAINT_VERIFY_TOKEN=hywoj-paint-local"

echo [hywOJ] ????????http://127.0.0.1:!HYWOJ_PORT!/
node server\src\index.js
pause
