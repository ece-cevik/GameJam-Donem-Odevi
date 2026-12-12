#!/usr/bin/env bash
# Veritabanı + yüklenen dosyaların yedeğini alır.
# Kullanım: npm run db:backup [hedef_klasör]   (varsayılan ./backups)
# Gereksinim: pg_dump (PostgreSQL istemcisi), tar. DATABASE_URL ortamdan veya .env'den okunur.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -z "${DATABASE_URL:-}" && -f .env ]]; then
  DATABASE_URL="$(grep -E '^DATABASE_URL=' .env | head -1 | cut -d= -f2- | tr -d '"')"
fi
: "${DATABASE_URL:?DATABASE_URL tanımlı değil}"
STORAGE_DIR="${STORAGE_DIR:-$(grep -E '^STORAGE_DIR=' .env 2>/dev/null | cut -d= -f2- | tr -d '"' || true)}"
STORAGE_DIR="${STORAGE_DIR:-./storage}"
OUT_DIR="${1:-./backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
umask 077                       # yedekler kişisel veri içerir: yalnızca sahibi okuyabilir
mkdir -p "$OUT_DIR"
DB_FILE="$OUT_DIR/db-$STAMP.dump"
FILES_FILE="$OUT_DIR/files-$STAMP.tar.gz"
# Prisma'ya özgü ?schema= parametresi pg_dump tarafından tanınmaz
PG_URL="${DATABASE_URL%%\?*}"
pg_dump --format=custom --no-owner --no-privileges --file="$DB_FILE" "$PG_URL"
if [[ -d "$STORAGE_DIR" ]]; then
  tar -czf "$FILES_FILE" -C "$(dirname "$STORAGE_DIR")" "$(basename "$STORAGE_DIR")"
fi
( cd "$OUT_DIR" && sha256sum "$(basename "$DB_FILE")" $( [[ -f "$FILES_FILE" ]] && basename "$FILES_FILE" ) > "SHA256SUMS-$STAMP" )
echo "Yedek alındı: $DB_FILE ${FILES_FILE:+ve $FILES_FILE}"
# Saklama: 14 günden eski yedekleri sil
find "$OUT_DIR" -maxdepth 1 -type f \( -name 'db-*.dump' -o -name 'files-*.tar.gz' -o -name 'SHA256SUMS-*' \) -mtime +14 -delete
