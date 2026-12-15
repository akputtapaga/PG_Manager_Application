#!/usr/bin/env bash
# Runs the daily rent automation (/api/cron) for every client. Scheduled by server-setup.sh.
set -uo pipefail
BASE="${PG_CLIENTS_DIR:-/srv/pg-clients}"
while IFS=, read -r slug domain port created; do
  [[ "$slug" == "slug" || -z "$slug" ]] && continue
  secret="$(grep '^CRON_SECRET=' "$BASE/$slug/.env" | cut -d= -f2-)"
  result="$(curl -s -m 120 -H "Authorization: Bearer $secret" "http://localhost:$port/api/cron")"
  echo "$(date '+%F %T') $slug: $result"
done < "$BASE/clients.csv"
