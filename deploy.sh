#!/bin/sh
# 互动剧场一键部署脚本（Ubuntu / Debian，需 root 权限）
# 用法：
#   sudo env ADMIN_PASSWORD='你的密码' DOMAIN='你的域名' EMAIL='你的邮箱' sh deploy.sh
# 可选变量：APP_DIR（默认 /opt/interactive-drama-editor）、PORT（默认 3001）
set -eu

APP_DIR="${APP_DIR:-/opt/interactive-drama-editor}"
REPO="${REPO:-https://github.com/jiajia-qing/interactive-drama-editor.git}"
PORT="${PORT:-3001}"
DOMAIN="${DOMAIN:-}"
EMAIL="${EMAIL:-}"

echo "==> 1/6 检查环境"
if ! command -v node >/dev/null 2>&1; then
  echo "安装 Node.js 20"
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi
if ! command -v git >/dev/null 2>&1; then
  apt-get install -y git
fi
NODE_BIN="$(command -v node)"
echo "node: $("$NODE_BIN" -v)"

echo "==> 2/6 获取代码"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull --ff-only
else
  mkdir -p "$(dirname "$APP_DIR")"
  git clone "$REPO" "$APP_DIR"
fi

echo "==> 3/6 安装依赖并构建"
cd "$APP_DIR"
npm ci
npm run build

echo "==> 4/6 后台密码"
if [ -z "${ADMIN_PASSWORD:-}" ]; then
  if [ -t 0 ]; then
    printf '请设置后台密码（建议只用字母数字）: '
    read -r ADMIN_PASSWORD
  else
    echo "未提供 ADMIN_PASSWORD，后台将保持免密（公网不建议）"
  fi
fi

echo "==> 5/6 配置开机自启"
cat >/etc/systemd/system/interactive-drama.service <<EOF
[Unit]
Description=Interactive Drama
After=network.target

[Service]
Type=simple
WorkingDirectory=$APP_DIR
Environment=PORT=$PORT
Environment=ADMIN_PASSWORD=${ADMIN_PASSWORD:-}
ExecStart=$NODE_BIN server/index.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
chmod 600 /etc/systemd/system/interactive-drama.service
systemctl daemon-reload
systemctl enable interactive-drama
systemctl restart interactive-drama

echo "==> 6/6 放行端口"
if command -v ufw >/dev/null 2>&1; then
  ufw allow "$PORT"/tcp || true
fi

if [ -n "$DOMAIN" ]; then
  echo "==> 配置 nginx 与 HTTPS（$DOMAIN）"
  apt-get install -y nginx certbot python3-certbot-nginx
  cat >/etc/nginx/sites-available/interactive-drama <<EOF
server {
  listen 80;
  server_name $DOMAIN;
  client_max_body_size 320M;
  location / {
    proxy_pass http://127.0.0.1:$PORT;
    proxy_set_header Host \$host;
    proxy_set_header X-Real-IP \$remote_addr;
    proxy_set_header X-Forwarded-Proto \$scheme;
  }
}
EOF
  ln -sf /etc/nginx/sites-available/interactive-drama /etc/nginx/sites-enabled/interactive-drama
  nginx -t
  systemctl reload nginx
  if [ -n "$EMAIL" ]; then
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect \
      || echo "证书申请失败，可稍后手动执行：certbot --nginx -d $DOMAIN"
  else
    echo "未提供 EMAIL，未自动申请证书；可手动执行：certbot --nginx -d $DOMAIN"
  fi
fi

echo
echo "部署完成"
systemctl --no-pager --lines=5 status interactive-drama || true
echo
if [ -n "$DOMAIN" ]; then
  echo "观众前台: http://$DOMAIN/"
  echo "后台管理: http://$DOMAIN/admin.html"
else
  echo "观众前台: http://服务器IP:$PORT/"
  echo "后台管理: http://服务器IP:$PORT/admin.html"
fi
