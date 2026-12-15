#!/usr/bin/env bash
# Updates every client to the code in the master copy (the unzipped kit folder):
#   1. replace the master copy with the new version (remove the old folder first, so deleted files go too):
#        cd /srv && rm -rf pg-manager && unzip -q pg-manager.zip
#   2. sudo bash /srv/pg-manager/deploy/update-all.sh             # all clients
#      sudo bash /srv/pg-manager/deploy/update-all.sh saicomfort  # one client
# For each client: backup database, copy new code (keeps .env, data, uploads, logo), migrate, build, restart.
# A client whose update fails keeps running its old version; the others continue.
set -uo pipefail

# Only one update at a time (two at once fight over the same folders and can hang a small server)
exec 9>/var/lock/pg-update.lock
if ! flock -n 9; then
  echo "Another update is already running. Wait for it to finish, then run this again."
  exit 1
fi

BASE="${PG_CLIENTS_DIR:-/srv/pg-clients}"
KIT="$(cd "$(dirname "$0")/.." && pwd)"
ONLY="${1:-}"
BACKUPS="${PG_BACKUP_DIR:-/srv/pg-backups}"
RSYNC_EXCLUDES=(--exclude .env --exclude .data --exclude node_modules --exclude .next --exclude .git --exclude 'public/client-logo.*' --exclude test-results)
echo "Master copy: $KIT (version $(node -p "require('$KIT/package.json').version"))"
ok=(); failed=()

while IFS=, read -r slug domain port created; do
  [[ "$slug" == "slug" || -z "$slug" ]] && continue
  [[ -n "$ONLY" && "$slug" != "$ONLY" ]] && continue
  dir="$BASE/$slug"
  echo "==> $slug ($domain)"
  (
    set -e
    cd "$dir"
    set -a; source .env; set +a
    mkdir -p "$BACKUPS"
    pg_dump "$DATABASE_URL" --no-owner -Fc -f "$BACKUPS/$slug-before-update-$(date +%F-%H%M).dump"
    rsync -a --delete "${RSYNC_EXCLUDES[@]}" "$KIT/" "$dir/"
    npm ci --no-audit --no-fund --loglevel=error
    npm run db:migrate --silent
    npm run build --silent > "/tmp/pg-build-$slug.log" 2>&1
    if id pgapp >/dev/null 2>&1 && [[ -n "$dir" && -d "$dir" ]]; then chown -R pgapp:pgapp "$dir"; fi
    if command -v pm2 >/dev/null; then pm2 reload "pg-$slug" >/dev/null; fi
  ) && ok+=("$slug") || failed+=("$slug")
done < "$BASE/clients.csv"

echo
echo "Updated: ${ok[*]:-none}"
if ((${#failed[@]})); then
  echo "FAILED:  ${failed[*]}  (see /tmp/pg-build-<name>.log; the old version may still be running)"
  exit 1
fi
