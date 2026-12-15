# PG Manager

Complete PG / hostel management software for Indian PG owners: live bed map, automatic monthly rent bills with UPI payment links, WhatsApp reminders, late fees, electricity split by meter, online check-in with Aadhaar upload and e-signed agreement, tenant app, food menu with meal skipping, complaints, expenses, reports and a public listing page that brings in enquiries.

Built with Next.js 16, React 19, Tailwind CSS 4, Drizzle ORM and PostgreSQL.

![Owner dashboard](docs/screenshots/dashboard.png)

| Bed map | On a phone |
|---|---|
| ![Bed map](docs/screenshots/bed-map.png) | ![Mobile screens](docs/screenshots/mobile.png) |

---

## Try it in 5 minutes

You need [Node.js 20 or newer](https://nodejs.org) installed.

```bash
npm install
npm run setup      # creates the local database and loads a demo PG
npm run dev
```

Open http://localhost:3000

| Who | Login |
|---|---|
| Owner | `demo@pgmanager.in` / `demo1234` |
| Manager | `manager@pgmanager.in` / `demo1234` |
| Tenant (at http://localhost:3000/t/login) | `98450 12345` / PIN `1234` |

No database to install: on your laptop the app uses a built-in Postgres (PGlite) saved in `.data/`.

To start empty instead of with the demo, skip `npm run setup` and open the app: it walks you through creating the owner account.

---

## What's inside

| Feature | Where |
|---|---|
| Dashboard: rent collected this month, occupancy, what needs attention, 6-month chart | `/app` |
| Live bed map, colour-coded paid / due / overdue / vacant / leaving; tap a bed to collect rent or fill it | `/app/beds` |
| Monthly bills created automatically, prorated for mid-month joiners, with electricity, food and late fees | `/app/rent` |
| UPI pay page per bill (QR + one-tap UPI apps), tenant reports UTR, owner confirms | `/pay/[token]` |
| WhatsApp reminders, receipts and links: one tap opens WhatsApp with the message typed in (free) | everywhere |
| Online check-in: details, Aadhaar + selfie, e-signed rental agreement, app PIN | `/join/[token]` |
| Tenant app: dues, pay, receipts, complaints with photo, skip meals, give notice | `/t` |
| Notice period, move-out with deposit settlement and refund | tenant profile |
| Electricity: meter readings per room, split by days stayed, added to next bill | `/app/electricity` |
| Food: weekly menu, today's plate count after skips | `/app/food` |
| Complaints and notices to tenants | `/app/complaints` |
| Expenses, profit report, CSV exports for Excel | `/app/expenses`, `/app/reports` |
| Public listing page with live vacancies and enquiry form | `/p/[slug]`, `/app/leads` |
| Import existing tenants from Excel | `/app/settings/import` |
| Owner + manager roles, light/dark mode, installable on phones (PWA) | |

## Guides: start with [`docs/0-START-HERE.md`](docs/0-START-HERE.md)

| # | Guide | What it covers |
|---|---|---|
| 0 | [Start here](docs/0-START-HERE.md) | The business model and the order to do things in |
| 1 | [Demo](docs/1-DEMO.md) | Run it on your laptop and online, to show PG owners |
| 2 | [Find & sell](docs/2-FIND-AND-SELL.md) | Finding PGs, WhatsApp scripts, Hinglish pitch, objections, pricing, quotation |
| 3 | [Server setup](docs/3-SERVER-SETUP.md) | One server for all your clients (one-time), or the Vercel alternative |
| 4 | [Add a client](docs/4-ADD-A-CLIENT.md) | Every step for each new PG: create, brand, set up, import, train, hand over |
| 5 | [Monthly operations](docs/5-MONTHLY-OPERATIONS.md) | Fees, updates, backups, support requests, removing a client, growing |
| 6 | [Optional integrations](docs/6-OPTIONAL-INTEGRATIONS.md) | Supabase Storage (Vercel only) |
| 7 | [Troubleshooting](docs/7-TROUBLESHOOTING.md) | Fixes for common problems |
| | [Demo script](docs/DEMO-SCRIPT.md) | The 60-second demo |
| | [Design notes](DESIGN-NOTES.md) | Design references and decisions |

## Server scripts (`deploy/`)

| Script | What it does |
|---|---|
| `server-setup.sh` | One-time: installs Node, Postgres, Caddy (HTTPS), PM2, daily jobs |
| `new-client.sh <name> <domain> "<PG name>"` | New PG client: database, app copy, settings, build, start, HTTPS |
| `update-all.sh [name]` | After unzipping a new version: backup, update and restart every client |
| `backup-all.sh` | Database + uploads of every client (runs nightly) |
| `restore-client.sh <name> <file>` | Restore one client from a backup |
| `cron-all.sh` | Daily rent automation for every client (runs at 7 AM IST) |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Run locally with hot reload |
| `npm run setup` | Create tables and load the demo PG |
| `npm run seed -- --reset` | Wipe everything and reload the demo |
| `npm run db:migrate` | Create / update tables in the database in `DATABASE_URL` |
| `npm run reset-password -- <email>` | Reset a forgotten owner/manager password |
| `npm run build && npm start` | Production build and server |
| `npm test` | Unit tests (billing rules, formatting, CSV) |
| `npm run test:e2e` | Browser tests of every flow (needs a Postgres test database, see below) |
| `npm run test:e2e:extra` | Daily job on a new month, late-fee reminder on WhatsApp, first-run setup |
| `npm run test:scripts` | Backup and restore scripts on a scratch client |

### Running the browser tests

```bash
npx playwright install chromium          # once
createdb pgmanager_test                  # any empty Postgres database
npm run build
TEST_DATABASE_URL=postgres://user:pass@localhost:5432/pgmanager_test npm run test:e2e

# Extra checks (they create and drop their own databases, so give an admin connection):
TEST_ADMIN_URL=postgres://user:pass@localhost:5432/postgres \
EXTRA_DATABASE_URL=postgres://user:pass@localhost:5432/pgmanager_extra \
FRESH_DATABASE_URL=postgres://user:pass@localhost:5432/pgmanager_fresh npm run test:e2e:extra
ADMIN_URL=postgres://user:pass@localhost:5432/postgres npm run test:scripts
```

## Project map

```
src/app/app/*        owner app pages          src/lib/billing.ts   rent, proration, late fee, electricity rules
src/app/t/*          tenant app               src/lib/rent.ts      bills, payments, receipts (database)
src/app/join/*       online check-in          src/lib/whatsapp.ts  message templates + sending
src/app/pay, receipt public bill and receipt  src/lib/upi.ts       UPI pay links + QR
src/app/p/*          public listing page      src/lib/storage.ts   ID / photo storage
src/app/actions/*    all server actions       src/db/schema.ts     database tables
src/app/api/*        cron, files, export, import template
```

Version history: [`CHANGELOG.md`](CHANGELOG.md). Licence: [`LICENSE.md`](LICENSE.md).
"# PG_Manager_Application" 
