#!/usr/bin/env bash
# Restores one client's database from a backup file (overwrites current data!).
#   sudo bash deploy/restore-client.sh saicomfort /srv/pg-backups/2026-12-01/saicomfort.dump
set -euo pipefail
SLUG="${1:-}"; FILE="${2:-}"
BASE="${PG_CLIENTS_DIR:-/srv/pg-clients}"
[[ -n "$SLUG" && -f "$FILE" ]] || { echo "Usage: sudo bash deploy/restore-client.sh <short-name> <backup.dump>"; exit 1; }
read -r -p "This replaces ALL current data of '$SLUG' with $FILE. Type the short-name to confirm: " c
[[ "$c" == "$SLUG" ]] || { echo "Cancelled."; exit 1; }
set -a; source "$BASE/$SLUG/.env"; set +a
command -v pm2 >/dev/null && pm2 stop "pg-$SLUG" >/dev/null || true
pg_restore --no-owner --clean --if-exists -d "$DATABASE_URL" "$FILE"
# Uploaded files (Aadhaar, photos) from the same backup day, if they were backed up.
UP="$(dirname "$FILE")/$SLUG-uploads.tar.gz"
if [[ -f "$UP" ]]; then
  mkdir -p "$BASE/$SLUG/.data"
  tar -xzf "$UP" -C "$BASE/$SLUG/.data"
  echo "Restored uploaded files from $UP"
fi
command -v pm2 >/dev/null && pm2 start "pg-$SLUG" >/dev/null || true
echo "Restored $SLUG from $FILE"
