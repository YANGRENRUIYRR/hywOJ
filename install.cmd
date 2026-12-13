@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

REM ---------- Options ----------
REM Default to China mirrors; --official or HYWOJ_MIRROR=0 use upstream.
REM --paint additionally installs Rust and builds the winter paintboard (optional).
set "MIRROR=%HYWOJ_MIRROR%"
if "%MIRROR%"=="" set "MIRROR=1"
set "WITH_PAINT=0"
for %%a in (%*) do (
  if /i "%%a"=="--mirror" set "MIRROR=1"
  if /i "%%a"=="-m" set "MIRROR=1"
  if /i "%%a"=="--official" set "MIRROR=0"
  if /i "%%a"=="-o" set "MIRROR=0"
  if /i "%%a"=="--paint" set "WITH_PAINT=1"
)
if "%MIRROR%"=="1" (
  set "NODE_DIST_BASE=https://registry.npmmirror.com/-/binary/node"
  set "NPM_REGISTRY_FLAG=--registry=https://registry.npmmirror.com"
  set "SQLITE_BINARY_HOST=https://registry.npmmirror.com/-/binary/better-sqlite3"
  set "RUSTUP_BASE=https://rsproxy.cn/rustup/dist"
  echo [hywOJ] ??¨´??????Node/npm??SQLite ????????npmmirror??
) else (
  set "NODE_DIST_BASE=https://nodejs.org/dist"
  set "NPM_REGISTRY_FLAG="
  set "SQLITE_BINARY_HOST=https://github.com/WiseLibs/better-sqlite3/releases/download"
  set "RUSTUP_BASE=https://static.rust-lang.org/rustup/dist"
  echo [hywOJ] ??¨´???
)

REM ---------- 1. Node.js 22 LTS -> .node ----------
set "LOCAL_NODE=%~dp0.node"
if not exist "!LOCAL_NODE!\node.exe" (
  echo [hywOJ] ?????? Node.js 22 LTS ?·Ú???
  set "NODE_VER="
  for /f "usebackq delims=" %%v in (`powershell -NoProfile -Command "try { $r = Invoke-RestMethod -TimeoutSec 30 '!NODE_DIST_BASE!/index.json'; ($r ^| Where-Object { $_.version -like 'v22.*' } ^| Select-Object -First 1).version } catch { 'v22.16.0' }"`) do set "NODE_VER=%%v"
  if not "!NODE_VER:~0,3!"=="v22" set "NODE_VER=v22.16.0"
  if exist "!LOCAL_NODE!" rmdir /s /q "!LOCAL_NODE!"
  if exist "!LOCAL_NODE!" (
    echo [hywOJ] ??????? .node???????? hywOJ ??????
    exit /b 1
  )
  mkdir "!LOCAL_NODE!"
  if not exist "%~dp0run" mkdir "%~dp0run"
  set "ARCHIVE=%~dp0run\node-download.zip"
  echo [hywOJ] ???????? Node.js !NODE_VER!??
  powershell -NoProfile -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing -TimeoutSec 600 -Uri '!NODE_DIST_BASE!/!NODE_VER!/node-!NODE_VER!-win-x64.zip' -OutFile '!ARCHIVE!'"
  if errorlevel 1 (
    echo [hywOJ] Node.js ?????????????????????
    exit /b 1
  )
  powershell -NoProfile -Command "$ErrorActionPreference='Stop'; Expand-Archive -Force -Path '!ARCHIVE!' -DestinationPath '!LOCAL_NODE!'"
  if errorlevel 1 (
    echo [hywOJ] Node.js ??????
    exit /b 1
  )
  REM Node archives wrap binaries in a versioned folder; flatten it into .node.
  powershell -NoProfile -Command "$ErrorActionPreference='Stop'; $root='!LOCAL_NODE!'; $dirs=@(Get-ChildItem -LiteralPath $root -Directory -Force); $files=@(Get-ChildItem -LiteralPath $root -File -Force); if ($dirs.Count -eq 1 -and $files.Count -eq 0) { $inner=Join-Path $root $dirs[0].Name; Get-ChildItem -LiteralPath $inner -Force | Move-Item -Destination $root -Force; Remove-Item -LiteralPath $inner -Recurse -Force }"
  if errorlevel 1 (
    echo [hywOJ] Node.js ??????????
    exit /b 1
  )
  del /f /q "!ARCHIVE!" >nul 2>&1
  if not exist "!LOCAL_NODE!\node.exe" (
    echo [hywOJ] ?????¦Ä??? node.exe
    exit /b 1
  )
)
set "PATH=%~dp0.node;%PATH%"
for /f "delims=" %%v in ('"%~dp0.node\node.exe" -v') do set "NODE_V=%%v"
set "NODE_VER_NUM=!NODE_V:~1!"
echo [hywOJ] Node.js !NODE_V! ????????????? .node??

REM ---------- 2. Frontend deps + build ----------
echo [hywOJ] ??????????????????
pushd "%~dp0web"
call npm install --no-audit --no-fund --include=dev !NPM_REGISTRY_FLAG!
if errorlevel 1 ( popd & echo [hywOJ] ????????????? & pause & exit /b 1 )
call npm run build
if errorlevel 1 ( popd & echo [hywOJ] ????????? & pause & exit /b 1 )
popd

REM ---------- 3. Backend deps ----------
echo [hywOJ] ????????????
pushd "%~dp0server"
REM better-sqlite3 ships prebuilt binaries; skip node-gyp so no VS build tools are needed.
call npm install --no-audit --no-fund --ignore-scripts !NPM_REGISTRY_FLAG!
if errorlevel 1 ( popd & echo [hywOJ] ????????????? & pause & exit /b 1 )
popd

REM ---------- 4. better-sqlite3 native binding ----------
set "SQLITE_DIR=%~dp0server\node_modules\better-sqlite3"
set "SQLITE_BIN=!SQLITE_DIR!\build\Release\better_sqlite3.node"
if exist "!SQLITE_BIN!" (
  echo [hywOJ] better-sqlite3 ?????????????
) else (
  if not exist "!SQLITE_DIR!\package.json" (
    echo [hywOJ] ¦Ä??? better-sqlite3???????????????????
    pause & exit /b 1
  )
  echo [hywOJ] ???? better-sqlite3 ???????÷Ïnode !NODE_VER_NUM!????
  pushd "!SQLITE_DIR!"
  "%~dp0.node\node.exe" "%~dp0server\node_modules\prebuild-install\bin.js" --host !SQLITE_BINARY_HOST! -r node -t !NODE_VER_NUM!
  if errorlevel 1 ( popd & echo [hywOJ] better-sqlite3 ??????????????? & pause & exit /b 1 )
  popd
  if not exist "!SQLITE_BIN!" (
    echo [hywOJ] better-sqlite3 ????????????!SQLITE_BIN!
    pause & exit /b 1
  )
  echo [hywOJ] better-sqlite3 ???????????
)

REM ---------- 5. Optional: Rust toolchain + winter paintboard ----------
if "%WITH_PAINT%"=="1" (
  echo [hywOJ] ??? Rust ???????? .rust????????????
  set "RUSTUP_HOME=%~dp0.rust\rustup"
  set "CARGO_HOME=%~dp0.rust\cargo"
  if not exist "!CARGO_HOME!\bin\cargo.exe" (
    if not exist "%~dp0.rust" mkdir "%~dp0.rust"
    curl -fSL --retry 5 --max-time 600 !RUSTUP_BASE!/x86_64-pc-windows-gnu/rustup-init.exe -o "%~dp0.rust\rustup-init.exe"
    if errorlevel 1 (
      echo [hywOJ] Rust ?????????????????????
      pause & exit /b 1
    )
    "%~dp0.rust\rustup-init.exe" -y --profile minimal --default-toolchain stable --default-host x86_64-pc-windows-gnu --no-modify-path
    if errorlevel 1 (
      echo [hywOJ] Rust ??????
      pause & exit /b 1
    )
  )
  if "%MIRROR%"=="1" (
    if not exist "!CARGO_HOME!" mkdir "!CARGO_HOME!"
    > "!CARGO_HOME!\config.toml" echo [source.crates-io]
    >> "!CARGO_HOME!\config.toml" echo replace-with = "rsproxy-sparse"
    >> "!CARGO_HOME!\config.toml" echo.
    >> "!CARGO_HOME!\config.toml" echo [source.rsproxy-sparse]
    >> "!CARGO_HOME!\config.toml" echo registry = "sparse+https://rsproxy.cn/index/"
  )
  set "PATH=!CARGO_HOME!\bin;%PATH%"
  REM Prefer a modern MinGW GCC; old Dev-Cpp GCC does not support --high-entropy-va.
  set "GCC_BIN=%USERPROFILE%\scoop\apps\gcc\current\bin\gcc.exe"
  if exist "!GCC_BIN!" (
    set "PATH=%USERPROFILE%\scoop\apps\gcc\current\bin;!PATH!"
    set "CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER=!GCC_BIN!"
    set "SELF_CONTAINED=!RUSTUP_HOME!\toolchains\stable-x86_64-pc-windows-gnu\lib\rustlib\x86_64-pc-windows-gnu\lib\self-contained"
    if exist "!SELF_CONTAINED!" set "RUSTFLAGS=!RUSTFLAGS! -L native=!SELF_CONTAINED!"
  )
  echo [hywOJ] ???????????
  pushd "%~dp0paintboard"
  call cargo build --release
  if errorlevel 1 (
    popd
    echo [hywOJ] ?????????????????????????????????? install.cmd --paint ????
  ) else (
    popd
    echo [hywOJ] ???????????
  )
)

echo.
echo [hywOJ] ?????¨À????? start.cmd ??????????? http://127.0.0.1:8000????
pause
