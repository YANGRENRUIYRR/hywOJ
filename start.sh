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

# systemd services start with a clean environment where HOME may be unset.
HOME="${HOME:-/root}"

# Keep deps and build outputs in sync with the current checkout, so install.sh is only needed once.
# Official npm registry is used by default; override with HYWOJ_NPM_REGISTRY if needed.
NPM_REGISTRY_FLAG=""
if [ -n "${HYWOJ_NPM_REGISTRY:-}" ]; then
  NPM_REGISTRY_FLAG="--registry=$HYWOJ_NPM_REGISTRY"
fi
echo "[hywOJ] 检查依赖与构建产物（更新后自动重建）…"
(cd server && npm install --no-audit --no-fund --include=dev $NPM_REGISTRY_FLAG)
(cd web && npm install --no-audit --no-fund --include=dev $NPM_REGISTRY_FLAG && npm run build)

# The Node paintboard runs inside the main process; the admin toggle
# (settings.paint_enabled) gates its HTTP/WS endpoints.
export NODE_ENV="${NODE_ENV:-production}"
exec node server/src/index.js
