#!/usr/bin/env bash
# hywOJ launcher (Linux / macOS / Git Bash)
set -euo pipefail
cd "$(dirname "$0")"
if [ -x "$PWD/.node/bin/node" ]; then
  export PATH="$PWD/.node/bin:$PWD/.node:$PATH"
elif ! node -v 2>/dev/null | grep -q '^v22\.'; then
  echo "[hywOJ] Node.js 22 LTS is required. Run install.sh to install the local Node 22." >&2
  exit 1
fi
export HYWOJ_PORT="${HYWOJ_PORT:-8000}"
export HYWOJ_PAINT_VERIFY_TOKEN="${HYWOJ_PAINT_VERIFY_TOKEN:-hywoj-paint-local}"

export RUSTUP_HOME="${RUSTUP_HOME:-$PWD/.rust/rustup}"
export CARGO_HOME="${CARGO_HOME:-$PWD/.rust/cargo}"
export PATH="$CARGO_HOME/bin:$PATH"
# systemd services start with a clean environment where HOME may be unset.
HOME="${HOME:-/root}"
if [ -d "$HOME/scoop/apps/gcc/current/bin" ]; then
  export PATH="$HOME/scoop/apps/gcc/current/bin:$PATH"
fi

# Keep deps and build outputs in sync with the current checkout, so install.sh is only needed once.
# Official npm registry is used by default; override with HYWOJ_NPM_REGISTRY if needed.
NPM_REGISTRY_FLAG=""
if [ -n "${HYWOJ_NPM_REGISTRY:-}" ]; then
  NPM_REGISTRY_FLAG="--registry=$HYWOJ_NPM_REGISTRY"
fi
echo "[hywOJ] 检查依赖与构建产物（更新后自动重建）…"
(cd server && npm install --no-audit --no-fund --include=dev $NPM_REGISTRY_FLAG)
(cd web && npm install --no-audit --no-fund --include=dev $NPM_REGISTRY_FLAG && npm run build)

# Rust's GNU target needs a modern MinGW linker plus its bundled libgcc_eh.
if command -v cygpath >/dev/null 2>&1 && command -v gcc >/dev/null 2>&1; then
  export CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER="$(cygpath -w "$(command -v gcc)")"
  SELF_CONTAINED="$RUSTUP_HOME/toolchains/stable-x86_64-pc-windows-gnu/lib/rustlib/x86_64-pc-windows-gnu/lib/self-contained"
  [ -d "$SELF_CONTAINED" ] && export RUSTFLAGS="${RUSTFLAGS:-} -L native=$(cygpath -w "$SELF_CONTAINED")"
fi
(cd paintboard && cargo build --release)

# The winter paintboard child process is managed by the Node server according
# to the admin toggle (settings.paint_enabled), so it is not started here.
export NODE_ENV="${NODE_ENV:-production}"
exec node server/src/index.js
