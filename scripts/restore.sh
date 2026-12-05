#!/usr/bin/env bash
# Menüce yedeğini geri yükler.
#
#   scripts/restore.sh backups/menuce-db-20261205-030000.dump [backups/menuce-uploads-20261205-030000.tar.gz]
#
# DİKKAT: hedef veritabanındaki mevcut veriler yedekteki hâliyle DEĞİŞTİRİLİR.
#   RESTORE_DB=ad   farklı bir veritabanına yükle (ör. yedeği denemek için; önceden oluşturulmuş olmalı)
#   YES=1           onay sorma (otomasyon için)
set -euo pipefail

cd "$(dirname "$0")/.."
DUMP="${1:?Kullanım: scripts/restore.sh <db.dump> [uploads.tar.gz]}"
UPLOADS="${2:-}"
[ -f "$DUMP" ] || { echo "Dosya yok: $DUMP" >&2; exit 1; }
[ -z "$UPLOADS" ] || [ -f "$UPLOADS" ] || { echo "Dosya yok: $UPLOADS" >&2; exit 1; }

target="${RESTORE_DB:-}"
shown="${target:-<POSTGRES_DB>}"
if [ "${YES:-}" != "1" ]; then
  printf '"%s" veritabanı %s yedeğiyle değiştirilecek%s. Devam? [e/H] ' "$shown" "$DUMP" "${UPLOADS:+ ve görseller geri yüklenecek}"
  read -r answer
  case "$answer" in e | E | evet | Evet) ;; *) echo "Vazgeçildi."; exit 1 ;; esac
fi

# Geri yükleme sırasında uygulama yazmasın (yalnızca canlı veritabanına yüklerken)
stopped=""
if [ -z "$target" ] && docker compose ps --status running --services 2>/dev/null | grep -qx app; then
  echo "Uygulama durduruluyor…"
  docker compose stop app
  stopped=1
fi

echo "Veritabanı geri yükleniyor…"
# --no-owner: nesneler geri yükleyen sahip rolüne ait olur; menuce_app yetkileri ve RLS politikaları dökümle gelir.
docker compose exec -T -e TARGET_DB="$target" db sh -c \
  'pg_restore -U "$POSTGRES_USER" -d "${TARGET_DB:-$POSTGRES_DB}" --clean --if-exists --no-owner --single-transaction --exit-on-error' \
  <"$DUMP"

if [ -n "$UPLOADS" ]; then
  echo "Görseller geri yükleniyor…"
  docker compose run --rm --no-deps -T app sh -c 'rm -rf /data/uploads/* && tar -xzf - -C /data' <"$UPLOADS"
fi

if [ -n "$stopped" ]; then
  echo "Uygulama başlatılıyor…"
  docker compose up -d app
fi
echo "Geri yükleme bitti."
