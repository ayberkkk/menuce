#!/usr/bin/env bash
# Menüce yedeği: veritabanı (pg_dump, özel biçim) + yüklenen görseller.
#
#   scripts/backup.sh                 # ./backups klasörüne
#   BACKUP_DIR=/srv/yedek scripts/backup.sh
#
# Ortam değişkenleri:
#   BACKUP_DIR        hedef klasör (varsayılan: ./backups)
#   BACKUP_KEEP_DAYS  bundan eski yedekler silinir (varsayılan: 14, 0 = silme)
#
# Docker compose projesinin kök klasöründen bağımsız çalışır; cron için uygundur.
set -euo pipefail

cd "$(dirname "$0")/.."
DEST="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$DEST"
umask 077 # yedekler müşteri ve personel verisi içerir: yalnızca sahibi okuyabilsin

log() { printf '%s %s\n' "$(date '+%F %T')" "$*"; }

# ── Veritabanı ──
db_file="$DEST/menuce-db-$STAMP.dump"
log "Veritabanı yedekleniyor → $db_file"
# Kullanıcı ve veritabanı adı konteynerin kendi ortamından okunur (şifre gerekmez).
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --compress=6' >"$db_file.part"
# Bozuk/yarım dosya kalmasın: dökümü doğrula, sonra adını ver
docker compose exec -T db pg_restore --list >/dev/null <"$db_file.part"
mv "$db_file.part" "$db_file"
log "  tamam ($(du -h "$db_file" | cut -f1))"

# ── Görseller ──
if docker compose ps --status running --services 2>/dev/null | grep -qx app; then
  up_file="$DEST/menuce-uploads-$STAMP.tar.gz"
  log "Görseller yedekleniyor → $up_file"
  docker compose exec -T app tar -czf - -C /data uploads >"$up_file.part"
  mv "$up_file.part" "$up_file"
  log "  tamam ($(du -h "$up_file" | cut -f1))"
else
  log "UYARI: app konteyneri çalışmıyor; görseller yedeklenmedi."
fi

# ── Eski yedekleri temizle ──
if [ "$KEEP_DAYS" -gt 0 ]; then
  find "$DEST" -maxdepth 1 -type f -name 'menuce-*' -mtime +"$KEEP_DAYS" -print -delete | sed 's/^/  silindi: /'
fi
log "Yedekleme bitti."
