# 7. Troubleshooting

## On your laptop

| Problem | Fix |
|---|---|
| `npm` or `node` "not found" | Install Node.js 22 LTS from nodejs.org, then close and reopen the terminal. |
| `npm install` fails | Check internet; delete `node_modules` and run `npm install` again. |
| Want a clean demo | `npm run seed -- --reset` |
| Want to start empty | Delete the `.data` folder, run `npm run db:migrate`, then `npm run dev` and open the app. |
| Port 3000 busy | `npm run dev -- -p 3005` |
| Testing `npm start` (production) on the laptop, can't stay logged in | Add `INSECURE_COOKIES=1` to `.env` (laptop only; never on a server). |

## On the server

| Problem | Fix |
|---|---|
| `new-client.sh`: "role already exists" / "folder already exists" | That short name was used before. Pick another, or remove the old one (guide 5.6). |
| `new-client.sh`: "Build failed" | Open the log it names (`/tmp/pg-build-<name>.log`). Usually the server ran out of memory: check `free -m` (the setup script adds 2 GB swap on small servers; run it again if `swapon --show` is empty), stop unused apps, or upgrade the server. |
| Address doesn't open | DNS not pointing to the server yet (wait up to an hour; check with `ping <address>`). Then `systemctl status caddy` and `cat /etc/caddy/sites/<name>.caddy`. |
| "Not secure" / no HTTPS | Caddy gets certificates only when the address points to the server (`ping <address>` shows your IP) and ports 80/443 are open. Check in this order: the cloud's firewall (Oracle: Security List rules for 80 and 443, guide 3.1 steps 9–10; DuckCloud: ask support to open ports 80 and 443), then the server (`ufw status`, `iptables -S INPUT`), then `journalctl -u caddy --since "10 min ago"`. |
| Oracle: "Out of capacity" when creating the server | Free Arm servers run out in busy regions. Try another Availability domain, a smaller size (1 OCPU / 6 GB), or try again later. |
| `Permission denied (publickey)` | Wrong key file or user. Oracle: `ssh -i <key file> ubuntu@<IP>` (not root). |
| Windows: "UNPROTECTED PRIVATE KEY FILE" | Run once: `icacls <key file> /inheritance:r /grant:r "$($env:USERNAME):R"` |
| `Permission denied` running a command on the server | You forgot `sudo -i` after logging in. |
| `update-all.sh`: build fails right after a new version | You unzipped over the old master copy. Do `cd /srv && rm -rf pg-manager && unzip -q <new zip>` and run `update-all.sh` again (guide 5.3). |
| App shows an error page | `pm2 logs pg-<name> --lines 100` |
| A client is "errored" in `pm2 ls` | `pm2 restart pg-<name>`; if it keeps failing, read the logs. |
| "SESSION_SECRET must be set" | The `.env` in the client folder is missing or broken. Compare with `.env.example`. |
| "DATABASE_URL is not set" | Same: check `.env`. |
| Logged out right after logging in | `APP_URL` must be the exact `https://` address the client uses. |
| Bills not created this month | Check the daily job ran: `tail /var/log/pg-cron.log`. Run it now: `sudo bash /srv/pg-manager/deploy/cron-all.sh`. |
| Backups failing | `tail /var/log/pg-backup.log`; check disk space with `df -h`. |
| Disk full | Old backups: `ls /srv/pg-backups`; logs: `pm2 flush`. |
| After a server reboot apps are down | `pm2 resurrect`; then `pm2 save`. (`server-setup.sh` sets this up to happen automatically.) |
| `update-all.sh` says one client FAILED | That client still runs its old version. Read `/tmp/pg-build-<name>.log`, fix, then `update-all.sh <name>`. |

## In the app

| Problem | Fix |
|---|---|
| UPI button does nothing on a laptop | UPI apps only open on phones. On a laptop, scan the QR code. |
| Tenant paid but it shows unpaid | If they used the QR, they must tap "I've already paid" and enter the UTR, then the owner confirms (Home → "says they paid"). |
| WhatsApp opens a chat instead of sending by itself | That's how it works: the message is typed in, tap Send. It's free and reaches every tenant. |
| Electricity not on bills | Readings for a month are added to the **next** month's bills. Enter readings, then check next month's bills (or create them). |
| Can't remove beds from a room | Tenants (current or past) are linked to them. Move tenants out first, or create a new room. |
| Late fee seems wrong | Settings → late fee per day, grace days and cap. Fees count from the due date and never exceed the cap. Owner can waive per bill. |
