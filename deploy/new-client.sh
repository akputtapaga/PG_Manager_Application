#!/usr/bin/env bash
# Adds a new PG client to this server: own database, own copy of the app, own domain with HTTPS.
#   sudo bash deploy/new-client.sh saicomfort pg.saicomfort.in "Sai Comfort PG"
# Optional: ACCENT=0f766e sudo -E bash deploy/new-client.sh ...
# Takes about 3-5 minutes (most of it is the build).
set -euo pipefail

SLUG="${1:-}"; DOMAIN="${2:-}"; NAME="${3:-PG Manager}"; ACCENT="${ACCENT:-}"
NAME="${NAME//\"/}"
BASE="${PG_CLIENTS_DIR:-/srv/pg-clients}"
# The master copy = the unzipped kit folder this script lives in (e.g. /srv/pg-manager).
KIT="$(cd "$(dirname "$0")/.." && pwd)"

if [[ -z "$SLUG" || -z "$DOMAIN" ]]; then
  echo "Usage: sudo bash deploy/new-client.sh <short-name> <domain> \"<PG name>\""
  echo "  short-name: lowercase letters/numbers only, e.g. saicomfort"
  exit 1
fi
[[ "$SLUG" =~ ^[a-z][a-z0-9]{1,30}$ ]] || { echo "short-name must be lowercase letters/numbers (2-31 chars), starting with a letter"; exit 1; }
[[ -f "$BASE/clients.csv" ]] || { mkdir -p "$BASE"; echo "slug,domain,port,created" > "$BASE/clients.csv"; }
if grep -q "^$SLUG," "$BASE/clients.csv"; then echo "Client '$SLUG' already exists."; exit 1; fi
if [[ -e "$BASE/$SLUG" ]]; then echo "Folder $BASE/$SLUG already exists."; exit 1; fi

# Next free port from 3001 upwards.
PORT=3001
while grep -q ",$PORT," "$BASE/clients.csv"; do PORT=$((PORT + 1)); done

# Never copied from the master copy: settings, data, uploads, builds, logos.
RSYNC_EXCLUDES=(--exclude .env --exclude .data --exclude node_modules --exclude .next --exclude .git --exclude 'public/client-logo.*' --exclude test-results)

rand() { head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
DB_PASS="$(rand 24)"

echo "==> [1/6] Database '$SLUG'"
sudo -u postgres psql -v ON_ERROR_STOP=1 -q <<SQL
CREATE ROLE "$SLUG" LOGIN PASSWORD '$DB_PASS';
CREATE DATABASE "$SLUG" OWNER "$SLUG";
REVOKE ALL ON DATABASE "$SLUG" FROM PUBLIC;
SQL

echo "==> [2/6] Code (copied from $KIT)"
mkdir -p "$BASE/$SLUG"
rsync -a "${RSYNC_EXCLUDES[@]}" "$KIT/" "$BASE/$SLUG/"
cd "$BASE/$SLUG"

SETUP_CODE="$(rand 10)"
echo "==> [3/6] Settings (.env)"
cat > .env <<EOF
DATABASE_URL=postgres://$SLUG:$DB_PASS@localhost:5432/$SLUG
SESSION_SECRET=$(rand 48)
APP_URL=https://$DOMAIN
CRON_SECRET=$(rand 32)
NEXT_PUBLIC_APP_NAME="$NAME"
NEXT_PUBLIC_ACCENT=${ACCENT#\#}
NEXT_PUBLIC_LOGO_URL=
REQUIRE_DATABASE_URL=1
SETUP_CODE=$SETUP_CODE
EOF
chmod 600 .env

echo "==> [4/6] Install, create tables, build (this takes a few minutes)"
npm ci --no-audit --no-fund --loglevel=error
npm run db:migrate --silent
npm run build --silent >/tmp/pg-build-$SLUG.log 2>&1 || { echo "Build failed, see /tmp/pg-build-$SLUG.log"; exit 1; }

echo "==> [5/6] Start the app on port $PORT"
if command -v pm2 >/dev/null; then
  id pgapp >/dev/null 2>&1 || useradd --system --home-dir "$BASE" --shell /usr/sbin/nologin pgapp
  [[ -n "$BASE" && -n "$SLUG" && -d "$BASE/$SLUG" ]] && chown -R pgapp:pgapp "$BASE/$SLUG"
  # Listens on localhost only (Caddy is the only way in) and runs as the unprivileged pgapp user.
  pm2 start npm --name "pg-$SLUG" --cwd "$BASE/$SLUG" --uid pgapp --gid pgapp -- start -- -p "$PORT" -H 127.0.0.1 >/dev/null
  pm2 save >/dev/null
else
  echo "   pm2 not installed; start it yourself: cd $BASE/$SLUG && npm start -- -p $PORT"
fi

echo "==> [6/6] Domain + HTTPS"
if [[ -z "${SKIP_CADDY:-}" ]] && command -v caddy >/dev/null; then
  mkdir -p /etc/caddy/sites
  cat > "/etc/caddy/sites/$SLUG.caddy" <<EOF
$DOMAIN {
	encode zstd gzip
	reverse_proxy localhost:$PORT
}
EOF
  systemctl reload caddy
else
  echo "   Skipped (no Caddy). Point $DOMAIN to localhost:$PORT in your web server."
fi

echo "$SLUG,$DOMAIN,$PORT,$(date +%F)" >> "$BASE/clients.csv"

echo
echo "Done: $NAME"
echo "  Open https://$DOMAIN and create the owner account (first-run setup)."
echo "  Setup code (that page asks for it; give it only to the owner): $SETUP_CODE"
echo "  Folder: $BASE/$SLUG   Port: $PORT   Logs: pm2 logs pg-$SLUG"
echo "  Logo: copy a square PNG to $BASE/$SLUG/public/client-logo.png, set NEXT_PUBLIC_LOGO_URL=/client-logo.png in .env,"
echo "        then: cd $BASE/$SLUG && npm run build && pm2 restart pg-$SLUG"
