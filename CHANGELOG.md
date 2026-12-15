# Changelog

## 1.3.7

- Licence changed to the Full Rights Edition: white-labelling and resale are now allowed, with no recurring fees. No change to the app itself.

## 1.3.6

- Removed managers (and moved-out tenants) lose access to exports and files immediately; fixed the redirect loop they hit.
- The database now refuses two current tenants in one bed, and two pending payment reports for one bill.
- Move-out, payments and bill edits are saved all-or-nothing; a moved-out tenant cannot be moved out again or revived.
- Aadhaar numbers are stored as the last 4 digits only (existing ones are masked on update; this cannot be undone except from a backup). ID photos already uploaded are not changed.
- Check-in asks for a masked copy when Aadhaar is chosen.
- Nightly backups can copy themselves off the server; server sizing in guide 3 corrected.

## 1.3.5 (2026-12-08) - docs only: server options simplified

- Server guide (3.1): two options only. Oracle Cloud Always Free (free) and DuckCloud VPS L2 (paid, about 15 clients), each with full step-by-step instructions in plain language. Other providers removed.
- No change to the app itself.

## 1.3.4 (2026-12-08) - docs only: more server options, zip name

- Server guide (3.1): added DuckCloud and a short comparison of Indian-friendly monthly VPS options.
- Guides 3 and 5: commands now use `pg-manager.zip` (rename your download), so they no longer break when the version number in the file name changes.
- No change to the app itself.

## 1.3.3 (2026-12-07) - proper home-screen icons

- "Add to Home screen" now gets a real app icon on Android and iPhone: PNG icons at 192 and 512 px,
  a maskable icon Android can shape to a circle or squircle, and an iPhone icon (180 px). Before, the
  app only had an SVG icon, so iPhones used a screenshot of the page and some Android phones made a
  plain shortcut instead of installing the app.
- Icons are drawn per client: the client's logo when `NEXT_PUBLIC_LOGO_URL` points to a PNG or JPG in
  `public/`, otherwise the app mark in the client's accent colour. The short name under the icon is the
  PG's name.

## 1.3.2 (2026-12-07) - WhatsApp is tap-to-send only

- Removed the optional WhatsApp Cloud API mode (automatic sending). Meta only delivers plain messages
  to people who wrote to the business in the last 24 hours, so automatic rent reminders would have been
  refused for most tenants. Every reminder, receipt and link now opens WhatsApp with the message typed
  in, and the owner taps Send: free, no Meta account, reaches every tenant.
- Removed `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` from `.env.example`, the "Remind all pending"
  button, and the automatic reminders from the daily job (it still creates bills and adds late fees).
- Guides updated: optional integrations, server checklist, pricing table and troubleshooting.

## 1.3.1 (2026-12-07) - full test pass and fixes

Fixes found while testing every feature:
- Network login limit now counts only wrong tries. Before, 40 successful sign-ins in 15 minutes from one
  Wi-Fi (a whole PG logging into the tenant app on day one) locked everyone out.
- Forms keep what you typed when something is wrong (wrong setup code, missing field). Before, every
  field was cleared and had to be typed again.
- Edit room, add room, edit listing, add property and edit tenant close after saving.
- Opening /login on a brand-new install goes to first-run setup.
- `restore-client.sh` also restores the uploaded files (Aadhaar, photos) from the same backup.

New tests (58 browser tests, 8 extra, 27 unit, 1 script check):
- WhatsApp reminder, receipt and app-link messages; WhatsApp Cloud API mode against a fake Meta server.
- Daily job on a new month: new bills, exact late fees, automatic reminders, no duplicates on a re-run.
- Mid-month joiner gets a prorated first bill.
- Extra charges, rejecting a UPI payment, creating a month's bills by hand.
- Edit tenant, change bed, reset app PIN, check-in link.
- Tenant app: notices, receipts, change PIN, give notice, sign out.
- Delete expense, enquiry stages, edit/add rooms, edit listing, remove manager, change password, sign out, dark mode.
- First-run setup with a setup code on an empty database; installable app manifest.
- Backup and restore scripts (`npm run test:scripts`).

## 1.3.0 (2026-12-05) - security hardening

- First-run setup needs the setup code printed by `new-client.sh` (stops anyone claiming a fresh install before its owner).
- Login limits per network too (40 tries / 15 min across all accounts), on top of per-account locks.
- Uploaded photos and PDFs are checked by their first bytes, not just the type the browser claims.
- Private file links only accept keys the app creates; public property photos matched exactly.
- Cron secret compared in constant time.
- Server: apps run as the unprivileged `pgapp` user and listen on 127.0.0.1 only (Caddy is the only way in).
  Existing servers: `sudo bash deploy/harden-existing.sh` once.
- `update-all.sh`: only one update at a time (lock).

## v1.2.0
- Removed the Razorpay integration. Tenants pay by UPI straight to the owner's UPI ID and the owner confirms (no gateway, no fees, no KYC).
- Migration `0002_remove_online_gateway` drops the two unused payment-link columns; existing installs apply it with `npm run db:migrate` (the update script does this).
- Server setup script adds 2 GB swap on small servers and opens ports 80/443 on clouds that block them (Oracle Cloud), then prints the server's IP.
- Guide 3 rewritten click by click: Oracle Cloud Always Free or a paid VPS, logging in with a key file or password (Windows and Mac), free DuckDNS address for testing, a 15-point test run, and the Vercel route step by step.
- Guide 6.1: test automatic WhatsApp free with Meta's test number.
- Guide 5.3: always replace the master copy when updating (unzipping over it left removed files behind).

## v1.1.0
- Server scripts for running many PG clients on one VPS: `deploy/server-setup.sh`, `new-client.sh`, `update-all.sh`, `backup-all.sh`, `restore-client.sh`, `cron-all.sh`
- Per-client branding without code changes: app name, logo, button colour (`.env`)
- Owner password reset command (`npm run reset-password`), owner can reset/remove managers
- Login and public-form limits stored in the database (work on any host)
- Privacy policy and terms pages per PG
- Faster bed map for PGs with years of bills
- New step-by-step guides: start here, demo, find & sell, server setup, add a client, monthly operations, integrations, troubleshooting

## v1.0.0
- First release: owner app, bed map, rent bills, UPI pay links, WhatsApp reminders, online check-in with KYC and e-signature, tenant app, electricity, food, complaints, expenses, reports, listing page, Excel import
