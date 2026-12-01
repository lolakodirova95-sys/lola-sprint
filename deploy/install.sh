#!/usr/bin/env bash
# Установка «Лолы Спринт» на чистый сервер Ubuntu 22.04/24.04.
# Запуск (одной строкой, от root):
#   curl -fsSL https://raw.githubusercontent.com/<ник>/lola-sprint/main/deploy/install.sh | bash -s -- <домен> <пароль-админки> <ник>/lola-sprint
# Повторный запуск безопасен: обновит код и перезапустит Лолу, данные участников не трогает.
set -euo pipefail

DOMAIN="${1:?Укажи домен, например app.lolakodirova.online}"
ADMIN_PASSWORD="${2:?Укажи пароль для админки}"
REPO="${3:?Укажи репозиторий, например lola/lola-sprint}"
APP=/opt/lola
DATA=/var/lib/lola

echo "==> 1/6 Системные пакеты"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq curl git ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https unzip >/dev/null

echo "==> 2/6 Node.js 20"
if ! command -v node >/dev/null || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
node -v

echo "==> 3/6 Caddy (HTTPS-сертификат получит сам)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg --yes
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq && apt-get install -y -qq caddy >/dev/null
fi

echo "==> 4/6 Код Лолы"
id lola >/dev/null 2>&1 || useradd --system --home "$APP" --shell /usr/sbin/nologin lola
if [ -d "$APP/.git" ]; then git -C "$APP" fetch -q origin && git -C "$APP" reset -q --hard origin/HEAD
else rm -rf "$APP"; git clone -q "https://github.com/$REPO.git" "$APP"; fi
cd "$APP" && npm ci --omit=dev --silent
mkdir -p "$DATA" && chown -R lola:lola "$DATA" "$APP"

echo "==> 5/6 Служба Лолы"
cat > /etc/lola.env <<ENV
PUBLIC_URL=https://$DOMAIN
DATA_DIR=$DATA
PORT=3000
ADMIN_PASSWORD=$ADMIN_PASSWORD
NODE_ENV=production
ENV
chmod 600 /etc/lola.env
cat > /etc/systemd/system/lola.service <<UNIT
[Unit]
Description=Lola Sprint MCP server
After=network.target
[Service]
User=lola
WorkingDirectory=$APP
EnvironmentFile=/etc/lola.env
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
  encode gzip
  reverse_proxy 127.0.0.1:3000
}
CADDY
# команда обновления: lola-update
cat > /usr/local/bin/lola-update <<UPD
#!/usr/bin/env bash
set -e
cd $APP && git fetch -q origin && git reset -q --hard origin/HEAD && npm ci --omit=dev --silent && chown -R lola:lola $APP && systemctl restart lola && echo "Лола обновлена"
UPD
chmod +x /usr/local/bin/lola-update
# резервная копия данных каждую ночь, хранится 14 дней
cat > /etc/cron.daily/lola-backup <<BK
#!/bin/sh
mkdir -p /var/backups/lola && tar -czf /var/backups/lola/lola-\$(date +%F).tgz -C $DATA . && find /var/backups/lola -name '*.tgz' -mtime +14 -delete
BK
chmod +x /etc/cron.daily/lola-backup
# файрвол, если включён
command -v ufw >/dev/null && ufw status | grep -q active && { ufw allow 80/tcp; ufw allow 443/tcp; } || true

systemctl daemon-reload
systemctl enable --now lola >/dev/null 2>&1
systemctl restart lola
systemctl reload caddy 2>/dev/null || systemctl restart caddy

echo "==> 6/6 Проверка"
sleep 3
if curl -fsS http://127.0.0.1:3000/health >/dev/null; then echo "Лола запущена."; else echo "Лола не запустилась. Лог: journalctl -u lola -n 50"; exit 1; fi
if curl -fsS --max-time 30 "https://$DOMAIN/health" >/dev/null 2>&1; then
  echo
  echo "ГОТОВО ✅"
else
  echo
  echo "Лола работает, но HTTPS для $DOMAIN ещё не готов."
  echo "Проверь, что A-запись домена $DOMAIN указывает на IP этого сервера: $(curl -fsS -4 ifconfig.me 2>/dev/null || hostname -I | cut -d' ' -f1)"
  echo "Сертификат появится сам через пару минут после того, как запись заработает."
fi
echo "Адрес коннектора для участников:  https://$DOMAIN/mcp"
echo "Админка (коды, менторство, эфиры): https://$DOMAIN/admin"
