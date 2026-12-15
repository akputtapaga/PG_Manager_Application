# 4. Add a PG client (45 minutes)

Do this for every PG that signs up (or starts a free trial). Example below: **Sai Comfort PG**.

## 4.1 Before the visit: collect from the owner

- [ ] PG business name (as tenants know it) and owner's name, mobile, email
- [ ] Logo (optional; a photo of their signboard is fine) and a colour they like
- [ ] Owner's **UPI ID** (GPay / PhonePe → profile → UPI ID). Rent goes straight here.
- [ ] Rent due day, late fee rule, electricity rate per unit, notice period, house rules
- [ ] Buildings, floors, room numbers, beds per room, rent per bed
- [ ] Current tenants (Excel / register photo): name, mobile, room, bed, rent, deposit paid, move-in date

## 4.2 Create their app (5 minutes, on your server)

Choose:
- a **short name**: lowercase letters/numbers, e.g. `saicomfort`
- a **web address**: `saicomfort.yourbrand.in` (works instantly with the wildcard from guide 3), or their own domain

Log in to the server as in [guide 3.2](3-SERVER-SETUP.md#32-log-in-to-the-server), type `sudo -i`, then:
```bash
ACCENT=0f766e bash /srv/pg-manager/deploy/new-client.sh saicomfort saicomfort.yourbrand.in "Sai Comfort PG"
```
`ACCENT` is optional: the main button colour as 6 hex digits without `#` (pick at [htmlcolorcodes.com](https://htmlcolorcodes.com)). Avoid green, amber and red; they mean paid, due and overdue in the app.

The script creates their database, copies the app, writes their settings, builds it, starts it and turns on HTTPS. It ends with **"Done: Sai Comfort PG"**.

**Their own domain instead** (e.g. `pg.saicomfortpg.in`): at their domain's DNS add an **A record** `pg` → your server IP, wait until it works, then use that address in the command.

**Their logo** (optional):
```bash
# 1. from your laptop (Oracle: add  -i <key file>  and use ubuntu@ instead of root@):
scp logo.png root@<server-ip>:~/
# 2. on the server, after sudo -i:
mv /home/*/logo.png /root/logo.png /srv/pg-clients/saicomfort/public/client-logo.png 2>/dev/null
cd /srv/pg-clients/saicomfort
sed -i 's|^NEXT_PUBLIC_LOGO_URL=.*|NEXT_PUBLIC_LOGO_URL=/client-logo.png|' .env
npm run build && pm2 restart pg-saicomfort
```
Use a square PNG or JPG, at least 512×512. It is also used as the app icon when the PG owner or a tenant adds the app to their phone's home screen.

## 4.3 Set up inside the app (20 minutes, with the owner)

1. Open `https://saicomfort.yourbrand.in` → **Set up your PG**. Enter the **setup code** that `new-client.sh` printed at the end (it's also in that client's `.env` as `SETUP_CODE`), then create the owner's account with their email and a temporary password. (You can also let the owner type their own: give them the setup code.) Without the code nobody can claim a fresh install.
2. **Properties** opens next: "Add property" → building name, area, city, boys / girls / co-living, floors, rooms per floor, beds per room, rent per bed. Repeat for each building. Click the pencil on any room to fix its number, beds, AC or rent.
3. **Settings → Business & rent rules**:
   - phone, email, address
   - **UPI ID** and the name shown in UPI apps
   - rent due day, late fee per day, grace days, late fee cap
   - electricity ₹ per unit, notice period, food charge (0 if included in rent)
   - house rules (tenants see them, and they go into the rental agreement)
4. **Settings → Import tenants from Excel**: download the template, fill one row per current tenant, in Excel: File → Save As → **CSV**, upload. Missing rooms/beds are created. Rows with problems are listed with the reason; fix and upload just those.
5. **Rent** → "Create … bills" for this month. From now on, bills are created automatically on the 1st.
6. **Settings → Team**: add the warden / manager login if they have one.
7. **Test the UPI**: Rent → open any bill (↗) → scan the QR with your phone and pay ₹1 (change the amount in your UPI app). Check the owner received it.

## 4.4 Get tenants on the app

- For each tenant: **Tenants** → open → **Reset app PIN** → **Send app link** (WhatsApp opens with the message ready). Tell them their PIN.
- New tenants from now on: **Add tenant → Create check-in link** → send on WhatsApp. They fill everything themselves (details, Aadhaar, selfie, signature, PIN). The owner presses **Approve**.

## 4.5 Train the owner (10 minutes)

Say this while showing each screen:
1. "This home screen tells you how much rent has come this month and who's late. Green is done, red needs you."
2. "Beds shows every room. Tap any bed: mark rent paid, call, or send a WhatsApp reminder."
3. "When a tenant pays by UPI and enters their reference, it shows at the top. Check your bank app, press Confirm. They get a receipt."
4. "New tenant? Add tenant → Create check-in link → send on WhatsApp. They fill everything and sign. You press Approve."
5. "Someone leaving? Open them → Move out & settle. It calculates the deposit refund."
6. "Bills are made automatically on the 1st. Late fees get added by themselves."
7. "Once a month, enter meter readings in Electricity; it's split and added to the next bill."
8. "Share your listing page link (Enquiries → Listing page) on Google Maps and Instagram. Enquiries come here."
9. "Forgot your password? Call me." (See guide 5.)

On their phone: Android: open the app in Chrome → ⋮ → **Add to Home screen**. iPhone: open it in Safari → Share → **Add to Home Screen**. The PG's icon appears on the home screen. Show tenants the same at check-in.

## 4.6 Handover checklist

- [ ] Owner signs in on phone and laptop, and changed the password (Settings → Your password)
- [ ] UPI tested with ₹1
- [ ] Rent rules and house rules filled in
- [ ] All rooms and beds match the building
- [ ] Current tenants imported, this month's bills created
- [ ] At least 3 tenants logged into the tenant app
- [ ] App on the owner's home screen
- [ ] Client added to your client register (guide 5), monthly fee date agreed
- [ ] Owner has your support number

## 4.7 What you can change per client without touching code

All in `/srv/pg-clients/<name>/.env`, then `npm run build && pm2 restart pg-<name>` in that folder:

| Setting | What it does |
|---|---|
| `NEXT_PUBLIC_APP_NAME` | Name in the header, browser tab and home-screen icon |
| `NEXT_PUBLIC_LOGO_URL` | Logo (file in `public/`) |
| `NEXT_PUBLIC_ACCENT` | Main button colour |
| `APP_URL` | Their web address (change it when moving to their own domain, and update the Caddy file in `/etc/caddy/sites/<name>.caddy`, then `systemctl reload caddy`) |

Everything else (business details, UPI, rules, rooms, staff) the owner changes inside the app.
