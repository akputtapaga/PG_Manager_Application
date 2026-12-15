#!/usr/bin/env bash
# One-time, for clients installed before v1.3: run each app as the unprivileged pgapp user and
# listen on localhost only (Caddy stays the only way in). Safe to run again.
#   sudo bash deploy/harden-existing.sh
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run with sudo."; exit 1; }
BASE="${PG_CLIENTS_DIR:-/srv/pg-clients}"
[[ -n "$BASE" && -f "$BASE/clients.csv" ]] || { echo "No clients list at $BASE/clients.csv"; exit 1; }
id pgapp >/dev/null 2>&1 || useradd --system --home-dir "$BASE" --shell /usr/sbin/nologin pgapp
while IFS=, read -r slug domain port created; do
  [[ "$slug" == "slug" || -z "$slug" || -z "$port" ]] && continue
  [[ "$slug" =~ ^[a-z0-9-]+$ && -d "$BASE/$slug" ]] || { echo "skip $slug"; continue; }
  echo "==> $slug"
  chown -R pgapp:pgapp "$BASE/$slug"
  pm2 delete "pg-$slug" >/dev/null 2>&1 || true
  pm2 start npm --name "pg-$slug" --cwd "$BASE/$slug" --uid pgapp --gid pgapp -- start -- -p "$port" -H 127.0.0.1 >/dev/null
done < "$BASE/clients.csv"
pm2 save >/dev/null
echo "Done. Check:  ss -ltnp | grep node   (should show 127.0.0.1 only)"
