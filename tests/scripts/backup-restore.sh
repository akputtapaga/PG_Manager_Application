#!/usr/bin/env bash
# Checks deploy/backup-all.sh and deploy/restore-client.sh end to end on a scratch client.
#   ADMIN_URL=postgres://user@host:port/postgres bash tests/scripts/backup-restore.sh
set -euo pipefail
ADMIN="${ADMIN_URL:-postgres://postgres@localhost:5432/postgres}"
DB_URL="${ADMIN%/*}/pgm_backup_check"
ROOT="$(mktemp -d)"; trap 'rm -rf "$ROOT"' EXIT
export PG_CLIENTS_DIR="$ROOT/clients" PG_BACKUP_DIR="$ROOT/backups"
mkdir -p "$PG_CLIENTS_DIR/demo/.data/uploads/org/kyc"
echo "slug,domain,port,created" > "$PG_CLIENTS_DIR/clients.csv"
echo "demo,demo.example.in,3401,$(date +%F)" >> "$PG_CLIENTS_DIR/clients.csv"
echo "DATABASE_URL=$DB_URL" > "$PG_CLIENTS_DIR/demo/.env"
echo "aadhaar" > "$PG_CLIENTS_DIR/demo/.data/uploads/org/kyc/a.jpg"

psql "$ADMIN" -qc "drop database if exists pgm_backup_check with (force)" -c "create database pgm_backup_check"
DATABASE_URL="$DB_URL" npx tsx scripts/migrate.ts >/dev/null
DATABASE_URL="$DB_URL" npx tsx scripts/seed.ts --reset >/dev/null
before=$(psql "$DB_URL" -tAc "select count(*) from tenants")

bash deploy/backup-all.sh
DUMP="$PG_BACKUP_DIR/$(date +%F)/demo.dump"
[[ -s "$DUMP" ]] || { echo "FAIL: no dump"; exit 1; }
tar -tzf "$PG_BACKUP_DIR/$(date +%F)/demo-uploads.tar.gz" | grep -q "uploads/org/kyc/a.jpg" || { echo "FAIL: uploads not in backup"; exit 1; }

# Something goes wrong: tenants are deleted and an upload is lost.
rm -rf "$PG_CLIENTS_DIR/demo/.data/uploads"
psql "$DB_URL" -qc "delete from payments; delete from invoices; delete from tenants"
[[ "$(psql "$DB_URL" -tAc "select count(*) from tenants")" == "0" ]]

# Wrong confirmation cancels; the right one restores.
if echo "nope" | bash deploy/restore-client.sh demo "$DUMP" >/dev/null 2>&1; then echo "FAIL: restore ran without confirmation"; exit 1; fi
echo "demo" | bash deploy/restore-client.sh demo "$DUMP"
[[ -f "$PG_CLIENTS_DIR/demo/.data/uploads/org/kyc/a.jpg" ]] || { echo "FAIL: uploads not restored"; exit 1; }
after=$(psql "$DB_URL" -tAc "select count(*) from tenants")
[[ "$after" == "$before" ]] || { echo "FAIL: restored $after tenants, expected $before"; exit 1; }
psql "$ADMIN" -qc "drop database pgm_backup_check with (force)"
echo "PASS: backup and restore ($before tenants back)"
