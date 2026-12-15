#!/usr/bin/env bash
# Backs up every client's database and uploaded files. Keeps 14 days.
#   sudo bash deploy/backup-all.sh
# Copy /srv/pg-backups off the server regularly (e.g. rclone to Google Drive), see docs.
set -uo pipefail
umask 077  # backups hold tenants' personal data: readable by root only

BASE="${PG_CLIENTS_DIR:-/srv/pg-clients}"
OUT="${PG_BACKUP_DIR:-/srv/pg-backups}/$(date +%F)"
mkdir -p "$OUT"
status=0

while IFS=, read -r slug domain port created; do
  [[ "$slug" == "slug" || -z "$slug" ]] && continue
  dir="$BASE/$slug"
  if (
    set -e
    set -a; source "$dir/.env"; set +a
    pg_dump "$DATABASE_URL" --no-owner -Fc -f "$OUT/$slug.dump"
    if [[ -d "$dir/.data/uploads" ]]; then tar -czf "$OUT/$slug-uploads.tar.gz" -C "$dir/.data" uploads; fi
  ); then
    echo "$(date +%T) backed up $slug"
  else
    echo "$(date +%T) BACKUP FAILED for $slug"; status=1
  fi
done < "$BASE/clients.csv"

# Off-server copy: put an rclone destination (e.g. gdrive-crypt:pg-backups) in /etc/pg-backup-remote.
REMOTE="${PG_BACKUP_REMOTE:-$(cat /etc/pg-backup-remote 2>/dev/null)}"
if [[ -n "$REMOTE" ]]; then
  if rclone copy "$OUT" "$REMOTE/$(basename "$OUT")"; then echo "$(date +%T) copied off the server"
  else echo "$(date +%T) OFF-SERVER COPY FAILED"; status=1; fi
else
  echo "$(date +%T) WARNING: backups are only on this server (see guide 5.4)"
fi

find "$(dirname "$OUT")" -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} + 2>/dev/null
exit $status
