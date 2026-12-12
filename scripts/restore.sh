#!/usr/bin/env bash
# Yedekten geri yükleme. DİKKAT: hedef veritabanındaki mevcut veriler silinir.
# Kullanım: npm run db:restore -- <db-XXXX.dump> [files-XXXX.tar.gz]
set -euo pipefail
cd "$(dirname "$0")/.."
DB_FILE="${1:?Kullanım: restore.sh <db.dump> [files.tar.gz]}"
FILES_FILE="${2:-}"
if [[ -z "${DATABASE_URL:-}" && -f .env ]]; then
  DATABASE_URL="$(grep -E '^DATABASE_URL=' .env | head -1 | cut -d= -f2- | tr -d '"')"
fi
: "${DATABASE_URL:?DATABASE_URL tanımlı değil}"
STORAGE_DIR="${STORAGE_DIR:-$(grep -E '^STORAGE_DIR=' .env 2>/dev/null | cut -d= -f2- | tr -d '"' || true)}"
STORAGE_DIR="${STORAGE_DIR:-./storage}"
# Bütünlük kontrolü (varsa)
SUMS="$(dirname "$DB_FILE")/SHA256SUMS-$(basename "$DB_FILE" | sed -E 's/^db-(.*)\.dump$/\1/')"
if [[ -f "$SUMS" ]]; then ( cd "$(dirname "$DB_FILE")" && sha256sum -c --ignore-missing "$(basename "$SUMS")" ); fi
if [[ "${CONFIRM:-}" != "yes" ]]; then
  read -r -p "Hedef veritabanındaki veriler silinecek. Devam? (yes/no) " ans
  [[ "$ans" == "yes" ]] || { echo "İptal edildi."; exit 1; }
fi
PG_URL="${DATABASE_URL%%\?*}"
pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction --dbname="$PG_URL" "$DB_FILE"
if [[ -n "$FILES_FILE" ]]; then
  mkdir -p "$STORAGE_DIR"
  # Arşivde yol kaçışı olmasın: yalnızca storage klasörü altına aç
  if tar -tzf "$FILES_FILE" | grep -Eq '(^/|(^|/)\.\.(/|$))'; then echo "Arşivde güvensiz yol var, iptal." >&2; exit 1; fi
  tar -xzf "$FILES_FILE" -C "$(dirname "$STORAGE_DIR")" --no-same-owner
fi
echo "Geri yükleme tamamlandı."
