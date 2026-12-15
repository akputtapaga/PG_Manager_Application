# 3. Set up your server (once, about 1 hour)

All your PG clients live on **one server that you rent**. Each client gets their own folder, database, web address and HTTPS on it. You do this guide once. After that, adding a client is one command ([`4-ADD-A-CLIENT.md`](4-ADD-A-CLIENT.md)).

**Do the whole guide once as a free test run before your first client** (section 3.9). Screen-record it: that recording is the proof the setup works, and you can watch it again next time.

```
 3.1 Get a server  →  3.2 Log in  →  3.3 Upload the kit  →  3.4 Run the setup script
 →  3.5 Open web ports  →  3.6 Point an address to the server  →  3.7 Security
 →  3.8 Add a test client  →  3.9 Test everything  →  3.10 Remove the test client
```

What you need: a laptop (Windows, Mac or Linux), the kit zip, and an email address. No coding. (The commands below call the zip `pg-manager.zip`. If your download has another name, like `pg-manager-v1.3.zip`, either rename it to `pg-manager.zip` or type its real name in the commands.)

---

## 3.1 Get a server

Pick **one** of these two.

### Option A: Oracle Cloud Always Free (₹0, good for testing and your first few clients)

Oracle gives one small Arm server free with no time limit. Signing up needs a debit/credit card for verification; you are not charged as long as you stay inside the "Always Free" limits. Limits change, so check [oracle.com/cloud/free](https://www.oracle.com/cloud/free/) before you start.

1. Go to [oracle.com/cloud/free](https://www.oracle.com/cloud/free/) → **Start for free**. Fill in your details, verify your email and phone, and add the card.
2. **Home region**: choose **India West (Mumbai)** or **India South (Hyderabad)**. You can't change it later, and free servers are only created in the home region.
3. When the console opens: menu (☰) → **Compute** → **Instances** → **Create instance**.
4. **Name**: `pg-server`.
5. **Image and shape** → **Edit**:
   - Image → **Change image** → **Canonical Ubuntu** → **24.04** → Select.
   - Shape → **Change shape** → **Ampere** → **VM.Standard.A1.Flex** → set **2 OCPUs** and **12 GB memory** (or whatever the page marks "Always Free-eligible") → Select.
6. **Networking**: keep the defaults; make sure **Assign a public IPv4 address** is on.
7. **Add SSH keys** → **Generate a key pair for me** → click **Save private key**. A file like `ssh-key-2026-12-04.key` downloads. Keep it safe; it's your password to the server. Move it to a folder you'll remember, e.g. `Documents/pg-server/`.
8. **Create**. After 1–2 minutes the instance shows **Running**. Copy the **Public IP address** (e.g. `140.238.12.34`). Your **username** is `ubuntu`.

If you see **"Out of capacity"**: try another **Availability domain** in step 6, try 1 OCPU / 6 GB, or try again in a few hours. Free Arm servers are popular.

**Open the web ports in Oracle's network** (Oracle blocks them by default; skip this and HTTPS will never work):

9. Open your instance → **Networking** tab (or "Primary VNIC") → click the **Subnet** name → **Security** tab → click the **Default Security List**.
10. **Add Ingress Rules**:
    - Source CIDR `0.0.0.0/0`, IP Protocol **TCP**, Destination Port Range `80` → **Add**.
    - Again with Destination Port Range `443`.

### Option B: Paid server with DuckCloud (for real clients, about ₹599/month)

**Why we suggest it:** DuckCloud is an Indian company, you pay in rupees with UPI, and you pay **month by month** (nothing upfront, no long contract). Its **VPS L2** plan is one of the lowest-priced monthly plans we found for a 4 GB server, and it is enough for about **10 PG clients** (take L3 for 15 to 20). When you outgrow it, you move to a bigger plan.

Prices when we checked (December 2026), all per month, GST extra. Prices change, so look at the store page on the day you buy:

| Plan | What you get | Price | How many PG clients |
|---|---|---|---|
| VPS L1 | 2 vCPU, 2 GB RAM, 40 GB disk | ₹449 | about 3 (testing and your first clients) |
| **VPS L2 (take this one to start)** | **2 vCPU, 4 GB RAM, 80 GB disk** | **₹599** | **about 10** |
| VPS L3 | 4 vCPU, 8 GB RAM, 160 GB disk | ₹799 | about 25 |
| VPS L4 | 6 vCPU, 16 GB RAM, 320 GB disk | ₹1,149 | 40 and more |

Each running client uses about 220 MB of memory, and the database and app builds need room too. Later, run `pm2 monit` on the server and move up a plan when memory runs low.

**Before you start, keep ready:** your phone with UPI (GPay, PhonePe or Paytm), an email address you check, and a place to save passwords (a notebook or a password app).

**Step 1: Make your DuckCloud account**
1. On your laptop or phone, open **my.duckcloud.in**.
2. Tap **Register**. Fill in your name, email, phone number, address and a password. Use your real details: the invoice (bill) is made from them.
3. If they send you an email to confirm your address, open it and tap the confirm link.

**Step 2: Order the server**
1. Open **my.duckcloud.in** again and log in. At the top, choose the **INR (₹)** flag so prices show in rupees.
2. Open the menu **Store** (or **Hosting**) → **Linux VPS**. You will see four plans: L1, L2, L3, L4.
3. Under **VPS L2**, tap **Order Now**, then **Add to Cart**. A box called "Added to Cart" may show other products. Ignore them and tap **Continue**.
4. On the next page, set **Billing Cycle = Monthly**.
5. If the page asks for any of these, fill them like this. If it does not ask, that is fine: DuckCloud will do it after you pay (see Step 4).
   - **Location**: choose **India**.
   - **Operating system**: choose **Ubuntu 24.04**. If 24.04 is not there, **Ubuntu 22.04** also works. Do not pick Windows, CentOS, AlmaLinux or Debian: this kit is made for Ubuntu.
   - **Hostname**: type `pg-server`.
   - **Root password**: make a long one (at least 14 characters with letters and numbers). **Write it down now.**
6. Tap **Continue** or **Checkout**.

**Step 3: Pay**
1. Check the total. It is the plan price plus 18% GST. For L2 that is about ₹707 for the first month.
2. Pay with **UPI** or your **RuPay card**. Other options may also show. Finish the payment in your UPI app.
3. You get an invoice by email. Keep it.

**Step 4: Get your server details**
1. After payment, wait a few minutes. The server is made by DuckCloud, so it can take a little while.
2. Check your email. DuckCloud may send your server details (IP address, username, password).
3. Also log in at **my.duckcloud.in** → **Manage Services** (the menu may be called **My Services**) → tap your VPS. Look for:
   - **IP address**: numbers like `103.21.45.67`. Copy it. This is your `<IP>` in the rest of this guide.
   - **Username**: usually `root`.
   - **Password**: the one you set, or the one they emailed.
4. Cannot find the IP or password, or the page shows no operating system? Open a ticket: **Support** → **Submit a Ticket** (my.duckcloud.in/submitticket.php) and write:
   > Hello, I ordered VPS L2. Please install Ubuntu 24.04 on it and send me the IP address and the root login. Thank you.

**Step 5: Check it is Ubuntu**
Do guide 3.2 below to log in. When you are in, type:
```bash
cat /etc/os-release
```
You should see `Ubuntu 24.04` (or `22.04`) in the first lines. If it shows anything else, open a ticket and ask them to install Ubuntu 24.04.

**Step 6: Do not forget the monthly payment**
- You pay every month. DuckCloud's pages do not mention automatic payment, so assume you must **pay each invoice yourself**. Put a reminder in your phone **5 days before** the date you first paid.
- If an invoice is left unpaid, the server can be switched off, and then **all your clients' apps stop**. Collect each client's monthly fee early so this never happens.
- Copy your backups off the server regularly (guide 5.4).

**Good to know**
- DuckCloud's servers use an older processor. Everything works fine; adding a new client (the build step) may just take a few minutes longer than on a new machine.
- The DuckCloud site does not say what its refund rules are for servers. If you might want your money back, ask support **before** you pay.
- Do the free test run (guide 3.9) on the same day you buy. If anything is wrong with the server itself, open a ticket straight away.

From here on, `<IP>` means your server's IP address and `<user>` means `ubuntu` (Oracle) or `root` (DuckCloud).

---

## 3.2 Log in to the server

You'll type commands into the server from your laptop's terminal.

**Windows**: press Start, type **PowerShell**, open it.
**Mac**: open **Terminal** (Cmd+Space → "Terminal").

**With Oracle (key file):**
```bash
# Mac / Linux: first make the key private (once)
chmod 600 ~/Documents/pg-server/ssh-key-*.key
ssh -i ~/Documents/pg-server/ssh-key-2026-12-04.key ubuntu@<IP>
```
```powershell
# Windows PowerShell
ssh -i $HOME\Documents\pg-server\ssh-key-2026-12-04.key ubuntu@<IP>
```
If Windows says **"UNPROTECTED PRIVATE KEY FILE"**, run this once, then try again:
```powershell
icacls $HOME\Documents\pg-server\ssh-key-2026-12-04.key /inheritance:r /grant:r "$($env:USERNAME):R"
```

**With DuckCloud (password login):**
```bash
ssh root@<IP>
```
When it asks for the password, type it (or paste it). **Nothing shows on the screen while you type: that is normal.** Press Enter.

The first time it asks **"Are you sure you want to continue connecting?"** → type `yes` and press Enter. When the prompt changes to something like `ubuntu@pg-server:~$`, you're on the server.

**Become the admin user** (do this every time you log in):
```bash
sudo -i
```
The prompt ends with `#` now. Every command in guides 3–5 assumes this. To leave the server: type `exit` twice.

---

## 3.3 Upload the kit to the server

Open a **second** terminal window on your laptop (keep the server one open). Go to the folder that has the zip, e.g. Downloads:

```bash
cd ~/Downloads
# Oracle (key file):
scp -i ~/Documents/pg-server/ssh-key-2026-12-04.key pg-manager.zip ubuntu@<IP>:~/
# DuckCloud:
scp pg-manager.zip root@<IP>:~/
```
(Windows: same commands in PowerShell, with `$HOME\Documents\...` paths. Or use the free app **WinSCP**: new site → your IP, user, password or key file → drag the zip across.)

Back in the **server** window (as `#`):
```bash
apt-get update && apt-get install -y unzip
mkdir -p /srv
mv /home/*/pg-manager.zip /root/pg-manager.zip /srv/ 2>/dev/null; ls /srv
cd /srv && unzip -q pg-manager.zip && ls
```
You should see `pg-manager` (and the zip). `/srv/pg-manager` is your **master copy**: every client is copied from it and updates go through it. Never run or edit the app inside it.

---

## 3.4 Run the setup script

```bash
bash /srv/pg-manager/deploy/server-setup.sh
```
It takes 3–6 minutes and installs everything:

| What | Why |
|---|---|
| Node.js 22 | runs the app |
| PostgreSQL | one private database per client |
| Caddy | gives every client address free HTTPS (the padlock), renews it automatically |
| PM2 | keeps every client running and restarts them after a reboot |
| 2 GB swap (small servers only) | stops builds failing for lack of memory |
| Web ports 80/443 (only if the server blocks them) | needed for HTTPS |
| Two daily jobs | **7:00 AM IST** rent automation for all clients (bills on the 1st, late fees); **3:00 AM IST** backups to `/srv/pg-backups` (kept 14 days) |

It ends with **`Server ready.  Public IP: …`**. If it stops with an error, run it again; it's safe to repeat. Still failing? Copy the last 20 lines into guide 7 or a search engine.

---

## 3.5 Check the web ports are open

On your **laptop**, open `http://<IP>` in a browser. Any page or a Caddy message means ports are open. "Can't reach this page" / timeout means they're blocked:
- **Oracle**: redo 3.1 steps 9–10 (Security List rules for 80 and 443).
- **DuckCloud**: if `http://<IP>` does not load after step 3.4, open a support ticket (my.duckcloud.in → Support → Submit a Ticket) and write: *"Please open ports 80 and 443 (and 22) for my VPS."*

---

## 3.6 Point an address to the server

Clients open their app at an address like `saicomfort.yourbrand.in`. That address must point to your server's IP.

### For real clients: your own domain (~₹800/year)

1. Buy one domain for your business, e.g. `yourbrand.in` (GoDaddy, Namecheap, Cloudflare and others).
2. In the domain's **DNS settings** add two **A records**:

   | Type | Name / Host | Value / Points to | TTL |
   |---|---|---|---|
   | A | `@` | `<IP>` | default |
   | A | `*` | `<IP>` | default |

   The `*` (wildcard) means every `anything.yourbrand.in` already points to your server, so new clients work instantly with no DNS changes.
3. If the DNS is on **Cloudflare**, set both records to **DNS only** (grey cloud), not "Proxied".
4. Wait 5–60 minutes. Check from your laptop: `ping test.yourbrand.in` should show your IP.

### For the free test run: DuckDNS (₹0)

1. Go to [duckdns.org](https://www.duckdns.org) → sign in (Google, GitHub, etc.).
2. In **sub domain** type a name, e.g. `mypgkit` → **add domain**.
3. In the **current ip** box next to it, paste your server IP → **update ip**.
4. You now have `mypgkit.duckdns.org`, and every `anything.mypgkit.duckdns.org` points to your server too. Check: `ping test.mypgkit.duckdns.org` shows your IP.

Use DuckDNS for testing and demos. Give paying clients an address on your own domain: it looks professional and you control it.

---

## 3.7 Security basics (5 minutes, do it)

```bash
apt-get install -y unattended-upgrades     # automatic security updates
```
- **DuckCloud (password login)**: also turn on the firewall: `ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable`
- **Oracle**: **don't** turn on `ufw`; Oracle's own rules (3.1 steps 9–10, and the setup script) already do this job.
- Use a long password or the key file. Never share the server login with clients. Keep the Oracle key file backed up (e.g. in your Google Drive); without it you can't log in.

---

## 3.8 Add a test client

```bash
bash /srv/pg-manager/deploy/new-client.sh test test.mypgkit.duckdns.org "Test PG"
```
(With your own domain: `test.yourbrand.in` instead.) It takes 3–5 minutes and ends with **`Done: Test PG`**.

Open `https://test.mypgkit.duckdns.org` on your phone. You should see the padlock and **Set up your PG**. The first visit can take up to a minute while the HTTPS certificate is created.

---

## 3.9 Test everything (30 minutes)

Tick each line. If one fails, guide 7 has the fix.

| # | Do | Expect |
|---|---|---|
| 1 | Open the test address | Padlock (HTTPS), **Set up your PG** page |
| 2 | Create the owner account (enter the setup code the script printed) | You land in the app; a wrong code is refused |
| 3 | **Properties** → add a building with 2 rooms × 2 beds | Bed map shows 4 grey (vacant) beds |
| 4 | **Settings** → put **your own UPI ID**, due day, late fee | Saved |
| 5 | **Add tenant** with **your own mobile number** → Rent → **Create bills** | One bill, bed turns amber |
| 6 | Open the bill's pay link on your phone → **Pay with GPay/PhonePe** → change amount to ₹1 → pay yourself | UPI app opens with the amount; ₹1 moves to your own account |
| 7 | On the pay page: **I've already paid** → enter the UTR from your UPI app | "The owner will confirm" |
| 8 | Owner app → Home → confirm the payment | Bed turns green, receipt link works |
| 9 | **Add tenant → Create check-in link** → open it on your phone, fill it with a photo + selfie + signature → owner **Approve** | Tenant appears, agreement page opens |
| 10 | Tenant app: `https://test.mypgkit.duckdns.org/t/login` with the tenant's mobile + PIN | Tenant home with dues |
| 11 | On the server: `bash /srv/pg-manager/deploy/cron-all.sh` | A line `test: {"ok":true,…}` |
| 12 | `bash /srv/pg-manager/deploy/backup-all.sh && ls /srv/pg-backups/$(date +%F)` | `test.dump` listed |
| 13 | `reboot` → wait 2 minutes → open the address again | App still works (PM2 restarted it) |
| 14 | Log in again (3.2) → `sudo -i` → `bash /srv/pg-manager/deploy/update-all.sh test` | `Updated: test` |
| 15 | Owner app → Rent → **Remind** on an unpaid bill | WhatsApp opens with the reminder typed in |

All green? Your server is ready for real clients.

---

## 3.10 Remove the test client

```bash
pm2 delete pg-test && pm2 save
rm -rf /srv/pg-clients/test /etc/caddy/sites/test.caddy && systemctl reload caddy
sudo -u postgres psql -c 'DROP DATABASE "test";' -c 'DROP ROLE "test";'
sed -i '/^test,/d' /srv/pg-clients/clients.csv
```

Next: [`4-ADD-A-CLIENT.md`](4-ADD-A-CLIENT.md).

---

## Alternative: Vercel + hosted database (no server to manage)

If you'd rather not manage a server, each client can be a separate Vercel project. It costs more per client and has more moving parts, so the server route above is recommended.

**Costs and limits** (check current pricing):
- Vercel's free **Hobby** plan is for non-commercial use: fine for **testing** and **your own demo**, not for paying clients. Clients need **Vercel Pro** (one Pro account can hold many client projects).
- Each client needs its own Postgres database: **Neon** (free plan allows several projects) or **Supabase** (free plan pauses idle projects after about a week).
- Vercel has no permanent disk, so ID photos and complaint photos go to **Supabase Storage** ([guide 6.1](6-OPTIONAL-INTEGRATIONS.md#61-supabase-storage-only-for-the-vercel-route)).

**Per client, step by step:**
1. **Database**: [neon.com](https://neon.com) → sign up → **New project** → name it after the client → region **Singapore** (closest to India) → copy the **connection string** (starts with `postgres://`).
2. **Photo storage**: follow [guide 6.1](6-OPTIONAL-INTEGRATIONS.md#61-supabase-storage-only-for-the-vercel-route) and keep the three values.
3. **Code**: on your laptop, unzip a fresh copy of the kit into a folder named after the client, open a terminal in it, run `npm install`.
4. **Vercel project**: run `npx vercel` → log in with email/GitHub → answer: set up and deploy? **Y** → scope: your account → link to existing project? **N** → project name: the client's short name → directory: **./** → modify settings? **N**. The first build may fail because settings are missing; that's expected.
5. **Settings**: [vercel.com](https://vercel.com) → the project → **Settings → Environment Variables**, add each (Environment: Production):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the Neon connection string |
   | `SESSION_SECRET` | 48 random letters and numbers (e.g. from a password generator) |
   | `APP_URL` | `https://` + the client's address, e.g. `https://app.saicomfortpg.in` |
   | `CRON_SECRET` | 32 random letters and numbers |
   | `NEXT_PUBLIC_APP_NAME` | the PG's name, e.g. `Sai Comfort PG` |
   | `NEXT_PUBLIC_ACCENT` | optional button colour, 6 hex digits without `#` |
   | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET` | from step 2 |
   | `REQUIRE_DATABASE_URL` | `1` |

6. **Deploy**: `npx vercel --prod`. The build creates the database tables. The included `vercel.json` already schedules the daily rent automation.
7. **Address**: project → **Settings → Domains** → add the client's address → Vercel shows a DNS record (usually a CNAME to `cname.vercel-dns.com`) → add it at the domain's DNS → wait until Vercel shows **Valid**.
8. Open the address → **Set up your PG**. Continue with section 4.3 of [`4-ADD-A-CLIENT.md`](4-ADD-A-CLIENT.md).

**Free test of the Vercel route**: do steps 1–6 with Hobby + Neon free, skip step 7 and use the `….vercel.app` address as `APP_URL`. Delete the project when done.
