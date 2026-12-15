# 5. Run it month to month

## 5.1 Your client register

The server keeps one in `/srv/pg-clients/clients.csv` (short name, address, port, date). Keep your own sheet with the business side too:

| Client | Owner | Phone | Address | Package | Setup paid | Monthly fee | Fee date | Notes |
|---|---|---|---|---|---|---|---|---|

## 5.2 Monthly routine (about 1 hour)

| When | Do |
|---|---|
| 1st–5th | Collect monthly fees by UPI. Send a short WhatsApp: "Sir, PG software fee for December: ₹999. UPI: yourname@okaxis". |
| Once a month | Copy backups off the server (5.4). |
| Once a month | Check the server: `pm2 ls` (all "online"?), `df -h` (disk below 80%?), `free -m`. |
| When you get a new kit version | Update all clients (5.3). |
| Any time | Answer support calls (5.5). |

Free uptime alerts: add every client address to [UptimeRobot](https://uptimerobot.com) (free plan) so you hear about a problem before the owner does.

## 5.3 Updating every client to a new version

When you receive a new version zip (e.g. `pg-manager-v1.3.4.zip`; rename it to `pg-manager.zip` to use the commands below as written):

1. Upload it from your laptop, the same way as in [guide 3.3](3-SERVER-SETUP.md#33-upload-the-kit-to-the-server):
   `scp pg-manager.zip root@<server-ip>:~/` (Oracle: `scp -i <key file> pg-manager.zip ubuntu@<server-ip>:~/`)
2. Log in ([guide 3.2](3-SERVER-SETUP.md#32-log-in-to-the-server)), `sudo -i`, then:
   ```bash
   mv /home/*/pg-manager.zip /root/pg-manager.zip /srv/ 2>/dev/null
   cd /srv && rm -rf pg-manager && unzip -q pg-manager.zip   # fresh master copy
   bash /srv/pg-manager/deploy/update-all.sh                     # updates every client
   ```
   Always **delete the old `pg-manager` folder before unzipping** (as above). Unzipping over it leaves files that the new version removed, and those can break the build. Deleting it is safe: clients live in `/srv/pg-clients`, not in the master copy.
For each client the script: backs up the database, copies the new code (keeps their settings, data, ID photos and logo), updates the database tables, rebuilds and restarts with no downtime. If one client fails, it keeps running its old version and the others continue; the summary at the end tells you which. To update just one client: `update-all.sh saicomfort`.

## 5.4 Backups

Automatic every night at 3:00 AM IST into `/srv/pg-backups/<date>/` (database + uploaded files per client, kept 14 days). Run one now: `sudo bash /srv/pg-manager/deploy/backup-all.sh`.

**Copy them off the server** (a dead server takes its backups with it). Set this up once and the nightly job does it for you:
1. `sudo apt-get install -y rclone`
2. `sudo rclone config`: add your Google Drive (or other storage), then add a **crypt** remote on top of it so the files are encrypted (call it `gdrive-crypt`). Save the crypt password somewhere safe; without it the backups cannot be opened.
3. `echo "gdrive-crypt:pg-backups" | sudo tee /etc/pg-backup-remote`
4. Run `sudo bash /srv/pg-manager/deploy/backup-all.sh` and check it says "copied off the server".

Old copies on the remote are not deleted automatically. Clear them monthly with `sudo rclone delete --min-age 60d gdrive-crypt:pg-backups`.

**Restore a client** (replaces their current data with the backup):
```bash
sudo bash /srv/pg-manager/deploy/restore-client.sh saicomfort /srv/pg-backups/2026-12-01/saicomfort.dump
```
Uploaded files: `tar -xzf /srv/pg-backups/<date>/saicomfort-uploads.tar.gz -C /srv/pg-clients/saicomfort/.data/`

## 5.5 Common support requests

| Owner says | You do |
|---|---|
| "I forgot my password" | `cd /srv/pg-clients/saicomfort && npm run reset-password -- owner@email.com` → tell them the new password, ask them to change it in Settings. |
| "My manager left" | Owner: Settings → Team → Remove. |
| "Manager forgot password" | Owner: Settings → Team → Reset password. |
| "A tenant forgot their PIN" | Owner: tenant's profile → Reset app PIN. |
| "Wrong amount on a bill" | Owner: Rent → Add charge (extra), or Waive fee (late fee). For rent changes: edit the tenant's rent in their profile; it applies from the next bill. |
| "The app is down" | `pm2 ls` → if a client isn't online: `pm2 restart pg-saicomfort`; see logs with `pm2 logs pg-saicomfort --lines 50`. |
| "I want my data" | Owner: Reports → download Tenants, Bills, Payments (opens in Excel). |

## 5.6 Remove a client (trial didn't convert, or they left)

Give them their data first (Reports → downloads), then:
```bash
pm2 delete pg-saicomfort && pm2 save
rm /etc/caddy/sites/saicomfort.caddy && systemctl reload caddy
sudo -u postgres dropdb saicomfort && sudo -u postgres dropuser saicomfort
mv /srv/pg-clients/saicomfort /srv/pg-backups/removed-saicomfort-$(date +%F)
sed -i '/^saicomfort,/d' /srv/pg-clients/clients.csv
```
Delete the moved folder after 30 days.

## 5.7 Growing to 20+ clients

- When `free -m` shows less than ~400 MB free, upgrade the server (most providers resize in a few clicks), or buy a second server, run [`3-SERVER-SETUP.md`](3-SERVER-SETUP.md) on it, and add new clients there.
- Keep a list of which client is on which server.
- Hire a part-time helper for owner training and support calls; keep server access to yourself.
