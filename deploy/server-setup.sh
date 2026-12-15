#!/usr/bin/env bash
# One-time setup of an Ubuntu 22.04/24.04 VPS that will host many PG clients.
# First unzip the kit to /srv so this file is /srv/pg-manager/deploy/server-setup.sh, then:
#   sudo bash /srv/pg-manager/deploy/server-setup.sh
# Installs: Node.js 22, PostgreSQL, Caddy (automatic HTTPS), PM2, and the daily jobs.
set -euo pipefail

if [[ $EUID -ne 0 ]]; then echo "Run with sudo: sudo bash deploy/server-setup.sh"; exit 1; fi

echo "==> Installing system packages"
apt-get update -y
apt-get install -y curl git rsync unzip ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https postgresql postgresql-contrib

if ! command -v node >/dev/null || [[ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]]; then
  echo "==> Installing Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

if ! command -v caddy >/dev/null; then
  echo "==> Installing Caddy"
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi

command -v pm2 >/dev/null || npm install -g pm2

# Small servers (1–2 GB RAM) run out of memory while building the app: add 2 GB swap once.
if [[ "$(swapon --noheadings | wc -l)" -eq 0 && "$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)" -lt 4000 ]]; then
  echo "==> Adding 2 GB swap (helps builds on small servers)"
  fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
  chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# Some clouds (e.g. Oracle Cloud) ship Ubuntu with iptables rules that block everything except SSH.
# Open web ports 80 and 443 above the blocking rule and keep it after reboots.
if command -v iptables >/dev/null && iptables -S INPUT 2>/dev/null | grep -q -- "-j REJECT"; then
  for port in 80 443; do
    iptables -C INPUT -p tcp -m state --state NEW --dport "$port" -j ACCEPT 2>/dev/null \
      || iptables -I INPUT "$(iptables -L INPUT --line-numbers | awk '/REJECT/ {print $1; exit}')" -p tcp -m state --state NEW --dport "$port" -j ACCEPT
  done
  echo "==> Opened ports 80 and 443 in iptables"
  if command -v netfilter-persistent >/dev/null; then netfilter-persistent save >/dev/null 2>&1 || true
  elif [[ -d /etc/iptables ]]; then iptables-save > /etc/iptables/rules.v4; fi
fi

BASE=/srv/pg-clients
mkdir -p "$BASE" /srv/pg-backups /etc/caddy/sites
[[ -f "$BASE/clients.csv" ]] || echo "slug,domain,port,created" > "$BASE/clients.csv"
grep -q "import sites/\*" /etc/caddy/Caddyfile 2>/dev/null || echo "import sites/*" >> /etc/caddy/Caddyfile
systemctl enable --now caddy postgresql

# PM2 restarts all clients after a server reboot.
pm2 startup systemd -u root --hp /root >/dev/null
# Apps run as this unprivileged user (pm2 --uid), so a bug in an app can't take over the server.
id pgapp >/dev/null 2>&1 || useradd --system --home-dir /srv/pg-clients --shell /usr/sbin/nologin pgapp
pm2 save >/dev/null || true

# Daily jobs: rent automation at 7:00 AM IST, backups at 3:00 AM IST (server clock in UTC).
SCRIPTS="$(cd "$(dirname "$0")" && pwd)"
cat > /etc/cron.d/pg-clients <<EOF
30 1 * * * root bash $SCRIPTS/cron-all.sh >> /var/log/pg-cron.log 2>&1
30 21 * * * root bash $SCRIPTS/backup-all.sh >> /var/log/pg-backup.log 2>&1
EOF

echo
IP="$(curl -s -4 -m 5 https://api.ipify.org || hostname -I | awk '{print $1}')"
echo "Server ready.  Public IP: $IP"
echo "Next: point your domain (and *.domain) to $IP, then run:"
echo "  sudo bash $SCRIPTS/new-client.sh <short-name> <domain> \"<PG name>\""
