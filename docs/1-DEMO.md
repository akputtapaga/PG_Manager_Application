# 1. Make your demo

You need a demo you can open on your phone in front of any PG owner, full of realistic data.

## 1.1 On your laptop (10 minutes)

1. Install [Node.js 22 LTS](https://nodejs.org). Check: open a terminal and run `node -v` (shows v22 or higher).
2. Unzip the kit, open a terminal **inside** the `pg-manager` folder, and run:
   ```bash
   npm install
   npm run setup
   npm run dev
   ```
3. Open http://localhost:3000

| Who | Login |
|---|---|
| Owner | `demo@pgmanager.in` / `demo1234` |
| Manager | `manager@pgmanager.in` / `demo1234` |
| Tenant (http://localhost:3000/t/login) | `98450 12345` / PIN `1234` |

The demo PG has 29 tenants, two buildings, six months of rent history, a few late payers, complaints and enquiries. Nothing else to install: the demo database is saved in the `.data` folder. To reset the demo any time: `npm run seed -- --reset`.

Practise the flow in [`DEMO-SCRIPT.md`](DEMO-SCRIPT.md) until you can do it in 60 seconds.

## 1.2 Online demo you can open anywhere (20 minutes)

Showing a demo from your own laptop is fine, but a link on your phone is better. Use one of these.

**Option A: on your server.** If you already did [`3-SERVER-SETUP.md`](3-SERVER-SETUP.md), add the demo as a client:
```bash
sudo bash /srv/pg-manager/deploy/new-client.sh demo demo.yourbrand.in "Sai Comfort PG"
cd /srv/pg-clients/demo && npm run seed -- --reset
```
Then add `NEXT_PUBLIC_DEMO_MODE=1` to `/srv/pg-clients/demo/.env`, and rebuild: `npm run build && pm2 restart pg-demo`. Demo mode fills in the demo logins on the sign-in page.

**Option B: Vercel + Neon, free.** Fine for a demo (it isn't a client's business), not for clients.
1. Create a free database at [neon.com](https://neon.com) → copy the connection string.
2. On your laptop, in the `pg-manager` folder, load the demo into it:
   ```bash
   DATABASE_URL="<neon connection string>" npm run seed -- --reset
   ```
   (Windows PowerShell: `$env:DATABASE_URL="<...>"; npm run seed -- --reset`)
3. Deploy: `npx vercel` → log in → accept the defaults (the first build may fail because settings are missing; that's expected). Then in the Vercel dashboard → your project → Settings → Environment Variables, add `DATABASE_URL`, `SESSION_SECRET` (any 40 random letters/numbers), `APP_URL` (your vercel.app address) and `NEXT_PUBLIC_DEMO_MODE=1`. Run `npx vercel --prod`.

Reset the online demo before important meetings so the red (late) beds are back: run step 2 again (or the seed command on your server).

## 1.3 Install it like an app on your phone

Open the demo link on your phone: Android: Chrome → menu (⋮) → **Add to Home screen**. iPhone: Safari → Share → **Add to Home Screen**. It opens full-screen from its own icon, like a real app. Do the same for owners during handover.
