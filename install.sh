#!/usr/bin/env bash
# hywOJ one-click installer (Linux / macOS / Git Bash)
# Installs Node.js 22 LTS into the local .node directory (no sudo), then installs dependencies and builds the frontend.
# On systemd-based Linux hosts it also installs (overwrites) the hywOJ.service unit; sudo may be required.
set -euo pipefail
cd "$(dirname "$0")"

say() { printf '\033[1;36m[hywOJ]\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m[hywOJ]\033[0m %s\n' "$*" >&2; exit 1; }

# ---------- 0. Upstream sources ----------
# Official sources are used by default. Individual endpoints can still be
# overridden with HYWOJ_NODE_DIST / HYWOJ_NPM_REGISTRY when a local mirror is
# explicitly required.
NODE_DIST_BASE="${HYWOJ_NODE_DIST:-https://nodejs.org/dist}"
NPM_REGISTRY="${HYWOJ_NPM_REGISTRY:-}"

# ---------- 1. Ensure Node.js 22 LTS ----------
need_node=0
if command -v node >/dev/null 2>&1; then
  major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  if [ "$major" = "22" ]; then say "检测到 Node.js $(node -v)；使用系统版本"; else need_node=1; fi
else
  need_node=1
fi

LOCAL_NODE="$PWD/.node"
if [ "$need_node" = "1" ]; then
  say "正在获取 Node.js 22 LTS 版本号…"
  ver="$(curl -fsSL --max-time 30 "$NODE_DIST_BASE/index.json" \
    | grep -o '"version":"v22\.[^"]*"' | head -n1 | cut -d'"' -f4 || true)"
  [ -n "${ver:-}" ] || ver="v22.16.0"
  say "安装 Node.js ${ver} 到 $LOCAL_NODE（无需管理员权限）"
  mkdir -p "$LOCAL_NODE"
  case "$(uname -s)" in
    MINGW*|MSYS*|CYGWIN*) pkg="win-x64.zip";; 
    Darwin) pkg="darwin-arm64.tar.gz"; [ "$(uname -m)" = "x86_64" ] && pkg="darwin-x64.tar.gz";;
    *) pkg="linux-x64.tar.xz"; [ "$(uname -m)" = "aarch64" ] && pkg="linux-arm64.tar.xz";;
  esac
  archive="$LOCAL_NODE/$pkg"
  curl -fSL --retry 3 --max-time 600 "$NODE_DIST_BASE/${ver}/node-${ver}-${pkg}" -o "$archive"
  tar -xf "$archive" -C "$LOCAL_NODE" --strip-components=1
  rm -f "$archive"
  export PATH="$LOCAL_NODE/bin:$LOCAL_NODE:$PATH"
else
  export PATH="$(dirname "$(command -v node)"):$PATH"
fi

node -v | grep -q '^v22\.' || fail "Node.js 22 未就绪，请检查网络后重试"
say "Node.js $(node -v) / npm $(npm -v) 就绪"

# ---------- 2. Install dependencies ----------
NPM_ARGS=(--no-audit --no-fund)
[ -n "${NPM_REGISTRY:-}" ] && NPM_ARGS+=(--registry "$NPM_REGISTRY")
say "安装后端依赖…"
(cd server && npm install "${NPM_ARGS[@]}")
say "安装前端依赖…"
(cd web && npm install "${NPM_ARGS[@]}")

# ---------- 3. Build frontend ----------
say "构建前端 SPA…"
(cd web && npm run build)

# ---------- 4. Install systemd service (Linux only, overwrite existing unit) ----------
# Skip on macOS / Git Bash and in containers where systemd is not PID 1.
if [ -d /run/systemd/system ] && command -v systemctl >/dev/null 2>&1; then
  SERVICE_NAME="hywoj.service"
  SERVICE_FILE="/etc/systemd/system/$SERVICE_NAME"
  SERVICE_TMP="$(mktemp)"
  INSTALL_HOME="${HOME:-/root}"
  cat > "$SERVICE_TMP" <<EOF
[Unit]
Description=hywOJ Online Judge
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=$PWD
Environment=NODE_ENV=production
Environment=HYWOJ_PORT=8000
Environment=HOME=$INSTALL_HOME
Environment=PATH=$PWD/.node/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
ExecStart=$PWD/.node/bin/node $PWD/server/src/index.js
Restart=on-failure
RestartSec=3
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF
  say "安装 systemd 服务并覆盖已有配置：$SERVICE_FILE"
  CAN_SYSTEMD=0
  if [ "$(id -u)" -eq 0 ]; then
    SUDO=""; CAN_SYSTEMD=1
  elif command -v sudo >/dev/null 2>&1; then
    SUDO="sudo"; CAN_SYSTEMD=1
  fi
  if [ "$CAN_SYSTEMD" = "1" ]; then
    # Remove legacy mixed-case units from earlier installs so only one service exists.
    # $SUDO is intentionally unquoted: an empty prefix must expand to nothing.
    for OLD_SVC in hywOJ.service HywOJ.service HYWOJ.service; do
      [ "$OLD_SVC" = "$SERVICE_NAME" ] && continue
      if [ -f "/etc/systemd/system/$OLD_SVC" ]; then
        $SUDO systemctl stop "$OLD_SVC" 2>/dev/null || true
        $SUDO systemctl disable "$OLD_SVC" 2>/dev/null || true
        $SUDO rm -f "/etc/systemd/system/$OLD_SVC"
        say "已移除旧服务单元：$OLD_SVC"
      fi
    done
    $SUDO install -m 644 "$SERVICE_TMP" "$SERVICE_FILE"
    $SUDO systemctl daemon-reload
    $SUDO systemctl enable "$SERVICE_NAME"
    $SUDO systemctl restart "$SERVICE_NAME"
  else
    cp -f "$SERVICE_TMP" "$PWD/$SERVICE_NAME"
    say "未找到 root 或 sudo 权限，服务单元已写入 $PWD/$SERVICE_NAME；请用 sudo 覆盖到 $SERVICE_FILE 后执行 systemctl daemon-reload && systemctl enable --now $SERVICE_NAME"
  fi
  rm -f "$SERVICE_TMP"
else
  say "当前系统无可用 systemd，跳过服务安装"
fi

say "安装完成！"
say "启动： bash start.sh   （或 cd server && npm start）"
say "首次打开 http://127.0.0.1:8000/ 注册的账号即为超级管理员。"
