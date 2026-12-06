#!/usr/bin/env bash
# Üretim .env'ini oluşturur: veritabanı şifreleri ve AUTH_SECRET rastgele üretilir, gerisi sorulur.
# Şifreler ekrana yazılmaz. Mevcut .env'in üzerine asla yazmaz.
#   bash scripts/setup-env.sh
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -e .env ]; then
  echo ".env zaten var, dokunulmadı. Yeniden oluşturmak için önce yedekleyip silin." >&2
  exit 1
fi

read -rp "Alan adı [menuce.wutify.com]: " DOMAIN
DOMAIN=${DOMAIN:-menuce.wutify.com}
read -rp "Süper yönetici e-postası (platforma giriş): " ADMIN_EMAIL
while :; do
  read -rsp "Süper yönetici şifresi (en az 12 karakter): " ADMIN_PASS; echo
  read -rsp "Şifre (tekrar): " ADMIN_PASS2; echo
  if [ "${#ADMIN_PASS}" -lt 12 ]; then echo "En az 12 karakter olmalı."; continue; fi
  if [ "$ADMIN_PASS" != "$ADMIN_PASS2" ]; then echo "Şifreler aynı değil."; continue; fi
  case "$ADMIN_PASS" in *"'"*) echo "Şifrede tek tırnak (') kullanmayın."; continue;; esac
  break
done
read -rsp "Resend API anahtarı (re_..., boş bırakılabilir): " RESEND; echo
read -rp "Bildirimlerin gideceği e-posta [$ADMIN_EMAIL]: " NOTIFY
NOTIFY=${NOTIFY:-$ADMIN_EMAIL}

# Bağlantı adreslerine (postgresql://…) girdiği için yalnızca hex
rnd() { openssl rand -hex 24; }

umask 077
cat > .env <<EOF
# Üretim ayarları: scripts/setup-env.sh ile oluşturuldu ($(date -I)). Bu dosyayı paylaşmayın.
COMPOSE_FILE=docker-compose.yml:docker-compose.nginx.yml
APP_HOST_PORT=3010

POSTGRES_USER=menuce_owner
POSTGRES_PASSWORD=$(rnd)
POSTGRES_DB=menuce
APP_DB_PASSWORD=$(rnd)
CREATE_TEST_DB=false

AUTH_SECRET=$(openssl rand -hex 32)
AUTH_URL=https://$DOMAIN
PUBLIC_BASE_URL=https://$DOMAIN

SEED_SAMPLE_DATA=false
SEED_SUPERADMIN_EMAIL='$ADMIN_EMAIL'
SEED_SUPERADMIN_PASSWORD='$ADMIN_PASS'

RESEND_API_KEY='$RESEND'
MAIL_FROM='Menüce <bildirim@$DOMAIN>'
MENUCE_NOTIFY_EMAIL='$NOTIFY'
# Abonelik sayfasında gösterilen havale/EFT bilgisi (banka, alıcı, IBAN)
MENUCE_PAYMENT_INFO=''
EOF
chmod 600 .env
echo ".env oluşturuldu (yalnızca root okuyabilir). Sonraki adım: docker compose up -d --build"
