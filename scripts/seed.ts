/**
 * Fills the database with a realistic demo PG (for testing, demos and recording reels).
 *   npm run seed            -> adds demo data (refuses if the database already has a business)
 *   npm run seed -- --reset -> wipes everything first
 * Owner login:  demo@pgmanager.in / demo1234
 * Tenant login: 98450 12345 / PIN 1234 (Rohan Sharma)
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { createDb, runMigrations } from "../src/db/connect";
import * as s from "../src/db/schema";
import { addMonths, dueDateFor, proratedRent, addDays, periodOf, splitElectricity, daysStayed, lateFee, sumLines } from "../src/lib/billing";
import type { InvoiceLine } from "../src/db/schema";

const today = process.env.FAKE_TODAY || new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const period = periodOf(today);

// Deterministic pseudo-random so every seed looks the same.
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)]!;

const boys = [
  "Rohan Sharma", "Aditya Verma", "Karthik Reddy", "Arjun Nair", "Vikram Singh", "Siddharth Rao", "Pranav Kulkarni",
  "Rahul Menon", "Aman Gupta", "Nikhil Joshi", "Harsh Patel", "Varun Iyer", "Abhishek Das", "Yash Agarwal",
  "Manish Yadav", "Deepak Choudhary", "Sameer Khan", "Ankit Mishra", "Rajat Bansal", "Tarun Hegde",
];
const girls = [
  "Priya Nair", "Ananya Iyer", "Sneha Reddy", "Kavya Menon", "Pooja Sharma", "Divya Pillai", "Riya Kapoor",
  "Meera Joshi", "Shreya Ghosh", "Aishwarya Rao", "Nisha Verma", "Tanvi Desai", "Ishita Sen", "Fatima Shaikh",
];
const workplaces = ["Infosys", "Flipkart", "Swiggy", "Wipro", "Accenture", "Meesho", "Christ University", "TCS", "Zerodha", "PES University", "Byju's", "Deloitte"];

async function main() {
  const { db, kind, close } = await createDb();
  await runMigrations(db, kind);
  const reset = process.argv.includes("--reset");
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.orgs);
  if (n > 0 && !reset) {
    console.log("Database already has a business. Run `npm run seed -- --reset` to wipe it and load the demo.");
    await close();
    return;
  }
  if (reset) {
    await db.execute(sql`TRUNCATE orgs, counters, rate_limits RESTART IDENTITY CASCADE`);
  }

  const [org] = await db
    .insert(s.orgs)
    .values({
      name: "Sai Comfort PG",
      phone: "9845000000",
      email: "hello@saicomfortpg.in",
      address: "14th Main, 5th Block, Koramangala, Bengaluru 560095",
      upiId: "saicomfortpg@okaxis",
      upiName: "Sai Comfort PG",
      rentDueDay: 5,
      lateFeePerDay: 50,
      lateFeeGraceDays: 2,
      lateFeeCap: 1000,
      electricityRate: 1000,
      foodCharge: 0,
      noticePeriodDays: 30,
      houseRules:
        "Gate closes at 11:00 PM. Visitors allowed in the common area till 8:00 PM. No smoking or alcohol inside the building. Keep your room clean; housekeeping comes daily except Sunday.",
    })
    .returning();
  await db.insert(s.users).values({
    orgId: org!.id,
    name: "Suresh Kumar",
    email: "demo@pgmanager.in",
    phone: "9845000000",
    passwordHash: await bcrypt.hash("demo1234", 10),
    role: "owner",
  });
  await db.insert(s.users).values({
    orgId: org!.id,
    name: "Manjunath (Warden)",
    email: "manager@pgmanager.in",
    passwordHash: await bcrypt.hash("demo1234", 10),
    role: "manager",
  });

  const props = await db
    .insert(s.properties)
    .values([
      {
        orgId: org!.id,
        name: "Sai Comfort Boys PG",
        slug: "sai-comfort-koramangala",
        area: "Koramangala 5th Block",
        city: "Bengaluru",
        address: "14th Main, 5th Block, Koramangala, Bengaluru 560095",
        gender: "boys",
        description:
          "Fully furnished rooms 5 minutes from Forum Mall, with home-style North and South Indian food, high-speed Wi-Fi and daily housekeeping.",
        amenities: ["Wi-Fi 100 Mbps", "3 meals a day", "Daily housekeeping", "Washing machine", "Power backup", "CCTV", "Hot water", "Two-wheeler parking"],
      },
      {
        orgId: org!.id,
        name: "Sai Comfort Ladies PG",
        slug: "sai-comfort-hsr",
        area: "HSR Layout Sector 2",
        city: "Bengaluru",
        address: "27th Main, Sector 2, HSR Layout, Bengaluru 560102",
        gender: "girls",
        description: "Safe, women-only PG with biometric entry, a resident warden and home-cooked food, near the HSR BDA complex.",
        amenities: ["Biometric entry", "Resident warden", "3 meals a day", "Wi-Fi", "Washing machine", "CCTV", "Hot water", "RO water"],
      },
    ])
    .returning();

  type Bed = { id: string; roomId: string; rent: number; roomName: string };
  const allBeds: { prop: (typeof props)[number]; beds: Bed[] }[] = [];
  const layouts = [
    // [floor, room, sharing, rent, ac]
    [
      [1, "101", 2, 9500, true], [1, "102", 3, 7500, false], [1, "103", 2, 9000, false], [1, "104", 1, 14000, true],
      [2, "201", 2, 9500, true], [2, "202", 3, 7500, false], [2, "203", 2, 9000, false], [2, "204", 1, 13500, false],
      [3, "301", 3, 7000, false], [3, "302", 2, 9000, false],
    ],
    [
      [1, "G1", 2, 10000, true], [1, "G2", 3, 8000, false], [1, "G3", 1, 15000, true],
      [2, "F1", 2, 10000, true], [2, "F2", 3, 8000, false], [2, "F3", 2, 9500, false],
    ],
  ] as const;
  for (const [pi, layout] of layouts.entries()) {
    const beds: Bed[] = [];
    for (const [floor, name, sharing, rent, ac] of layout) {
      const [room] = await db
        .insert(s.rooms)
        .values({ propertyId: props[pi]!.id, name, floor, sharing, rent, ac, meterNo: `MTR-${name}` })
        .returning();
      for (let b = 0; b < sharing; b++) {
        const [bed] = await db.insert(s.beds).values({ roomId: room!.id, label: String.fromCharCode(65 + b) }).returning();
        beds.push({ id: bed!.id, roomId: room!.id, rent, roomName: name });
      }
    }
    allBeds.push({ prop: props[pi]!, beds });
  }

  // Tenants: fill most beds, leave a few vacant.
  const pin = await bcrypt.hash("1234", 10);
  type T = typeof s.tenants.$inferSelect;
  const tenants: T[] = [];
  let phoneN = 12345;
  for (const { prop, beds } of allBeds) {
    const names = prop.gender === "boys" ? [...boys] : [...girls];
    const vacantEvery = prop.gender === "boys" ? 7 : 5;
    for (const [i, bed] of beds.entries()) {
      if (i % vacantEvery === vacantEvery - 1) continue; // vacant
      const name = names.shift();
      if (!name) break;
      const monthsAgo = Math.floor(rand() * 14) + 1;
      let moveIn = addDays(`${addMonths(period, -monthsAgo)}-01`, Math.floor(rand() * 20));
      if (i === 2) moveIn = addDays(today, -9); // a recent joiner (prorated bill)
      const deposit = bed.rent * 2;
      const status = i === 5 || i === 11 ? "notice" : "active";
      const moveOut = status === "notice" ? addDays(today, i === 5 ? 9 : 21) : null;
      const [t] = await db
        .insert(s.tenants)
        .values({
          orgId: org!.id,
          propertyId: prop.id,
          bedId: bed.id,
          name,
          phone: name === "Rohan Sharma" ? "9845012345" : `9${String(800000000 + phoneN++ * 7919).slice(0, 9)}`,
          email: `${name.split(" ")[0]!.toLowerCase()}@gmail.com`,
          gender: prop.gender === "boys" ? "male" : "female",
          occupation: rand() > 0.35 ? "Working professional" : "Student",
          workplace: pick(workplaces),
          homeAddress: pick(["Mysuru, Karnataka", "Kochi, Kerala", "Hyderabad, Telangana", "Jaipur, Rajasthan", "Patna, Bihar", "Nagpur, Maharashtra", "Chennai, Tamil Nadu", "Lucknow, Uttar Pradesh"]),
          emergencyName: "Parent",
          emergencyPhone: `94${String(Math.floor(rand() * 1e8)).padStart(8, "0")}`,
          idType: "Aadhaar",
          idNumber: `XXXX XXXX ${String(1000 + Math.floor(rand() * 8999))}`,
          pinHash: pin,
          status,
          rent: bed.rent,
          deposit,
          depositPaid: deposit,
          moveInDate: moveIn,
          noticeDate: status === "notice" ? addDays(today, -20) : null,
          moveOutDate: moveOut,
          agreementSignedAt: new Date(`${moveIn}T10:00:00+05:30`),
          kycVerified: true,
          foodOpted: true,
        })
        .returning();
      tenants.push(t!);
    }
  }
  // One tenant mid-onboarding (filled the form, waiting for owner approval).
  {
    const { prop, beds } = allBeds[0]!;
    const free = beds.find((b) => !tenants.some((t) => t.bedId === b.id))!;
    const [t] = await db
      .insert(s.tenants)
      .values({
        orgId: org!.id,
        propertyId: prop.id,
        bedId: free.id,
        name: "Kunal Bhatia",
        phone: "9886044321",
        email: "kunal.b@gmail.com",
        occupation: "Working professional",
        workplace: "Swiggy",
        homeAddress: "Indore, Madhya Pradesh",
        idType: "Aadhaar",
        idNumber: "XXXX XXXX 5521",
        pinHash: pin,
        status: "onboarding",
        rent: free.rent,
        deposit: free.rent * 2,
        moveInDate: addDays(today, 2),
        agreementSignedAt: new Date(),
      })
      .returning();
    void t;
  }

  // Meter readings for the last 3 months.
  const roomsAll = await db.select().from(s.rooms);
  for (let m = 6; m >= 1; m--) {
    const p = addMonths(period, -m);
    for (const r of roomsAll) {
      const base = 1000 + Math.floor(rand() * 4000) + (6 - m) * 140;
      const used = r.ac ? 110 + Math.floor(rand() * 90) : 45 + Math.floor(rand() * 50);
      await db.insert(s.meterReadings).values({ roomId: r.id, period: p, previous: base, current: base + used * r.sharing / 2 | 0 });
    }
  }

  // Invoices for the last 3 months + this month, with payments.
  let inv = 0;
  let rcp = 0;
  const bedRoom = new Map(allBeds.flatMap((x) => x.beds).map((b) => [b.id, b]));
  for (let m = 5; m >= 0; m--) {
    const p = addMonths(period, -m);
    const prevReadings = await db.select().from(s.meterReadings).where(sql`${s.meterReadings.period} = ${addMonths(p, -1)}`);
    // electricity shares by room
    const elec = new Map<string, number>();
    for (const r of prevReadings) {
      const occ = tenants.filter((t) => t.bedId && bedRoom.get(t.bedId)?.roomId === r.roomId);
      const split = splitElectricity(r.current - r.previous, org!.electricityRate, occ.map((t) => ({ tenantId: t.id, days: daysStayed(addMonths(p, -1), t.moveInDate, t.moveOutDate) })));
      for (const sh of split.shares) elec.set(sh.tenantId, sh.amount);
    }
    for (const t of tenants) {
      const r = proratedRent(t.rent, p, t.moveInDate, t.moveOutDate);
      if (r.amount <= 0) continue;
      const lines: InvoiceLine[] = [{ kind: "rent", label: r.prorated ? `Rent (${r.stayed} of ${r.total} days)` : "Rent", amount: r.amount }];
      const e = elec.get(t.id);
      if (e) lines.push({ kind: "electricity", label: "Electricity", amount: e });
      const normalDue = dueDateFor(p, org!.rentDueDay);
      const due = t.moveInDate > normalDue && t.moveInDate.startsWith(p) ? t.moveInDate : normalDue;
      // Who pays: older months all paid except two chronic late payers; this month ~65% paid.
      const chronic = t.name === "Vikram Singh" || t.name === "Riya Kapoor";
      let paidFully = m > 0 ? !(chronic && m === 1) : rand() < 0.62;
      if (t.name === "Rohan Sharma" && m === 0) paidFully = false;
      if (m === 0 && today < due) paidFully = rand() < 0.5;
      const isLate = !paidFully && due < today;
      if (isLate) {
        const fee = lateFee(due, today, { perDay: org!.lateFeePerDay, graceDays: org!.lateFeeGraceDays, cap: org!.lateFeeCap });
        if (fee > 0) lines.push({ kind: "late_fee", label: "Late fee", amount: fee });
      }
      const total = sumLines(lines);
      inv++;
      const [invoice] = await db
        .insert(s.invoices)
        .values({
          orgId: org!.id,
          tenantId: t.id,
          number: `INV-${p.replace("-", "").slice(2)}-${String(inv).padStart(4, "0")}`,
          period: p,
          lines,
          total,
          paid: paidFully ? total : 0,
          dueDate: due,
          status: paidFully ? "paid" : "unpaid",
        })
        .returning();
      if (paidFully) {
        rcp++;
        const payDay = addDays(due, Math.floor(rand() * 6) - 4);
        const when = payDay > today ? today : payDay;
        let paidAt = new Date(`${when}T${String(9 + Math.floor(rand() * 11)).padStart(2, "0")}:${String(Math.floor(rand() * 59)).padStart(2, "0")}:00+05:30`);
        if (paidAt.getTime() > Date.now()) paidAt = new Date(Date.now() - Math.floor(rand() * 20 + 1) * 3600 * 1000);
        await db.insert(s.payments).values({
          orgId: org!.id,
          tenantId: t.id,
          invoiceId: invoice!.id,
          amount: total,
          method: rand() > 0.2 ? "upi" : "cash",
          reference: `4${Math.floor(rand() * 1e11)}`,
          status: "confirmed",
          receiptNo: `RCP-${String(rcp).padStart(5, "0")}`,
          paidAt,
        });
      } else if (m === 0 && (t.name === "Aditya Verma" || t.name === "Sneha Reddy")) {
        // Tenant says they paid by UPI; owner must verify the UTR.
        await db.insert(s.payments).values({
          orgId: org!.id,
          tenantId: t.id,
          invoiceId: invoice!.id,
          amount: total,
          method: "upi",
          reference: `43${Math.floor(rand() * 1e10)}`,
          status: "verifying",
          paidAt: new Date(),
        });
      }
    }
  }
  await db.insert(s.counters).values([
    { key: `inv-${period}`, value: inv },
    { key: "receipt", value: rcp },
  ]);

  // Deposits (count them as payments for the ledger, dated move-in).
  for (const t of tenants) {
    await db.insert(s.payments).values({
      orgId: org!.id,
      tenantId: t.id,
      amount: t.deposit,
      method: "upi",
      kind: "deposit",
      status: "confirmed",
      receiptNo: `DEP-${t.id.slice(0, 6).toUpperCase()}`,
      paidAt: new Date(`${t.moveInDate}T11:00:00+05:30`),
    });
  }

  // Expenses for 6 months.
  const cats: [string, number, number][] = [
    ["Groceries & vegetables", 52000, 68000],
    ["Cook & staff salaries", 58000, 58000],
    ["Electricity (BESCOM)", 21000, 32000],
    ["Internet", 4800, 4800],
    ["Maintenance & repairs", 2500, 16000],
    ["Water tanker", 3000, 7500],
    ["Housekeeping supplies", 3500, 6000],
  ];
  for (let m = 5; m >= 0; m--) {
    const p = addMonths(period, -m);
    for (const [ci, [cat, lo, hi]] of cats.entries()) {
      if (m === 0 && ci !== 0 && ci !== 3 && ci !== 6) continue; // this month: only a few bills paid so far
      const d = m === 0 ? (today < `${p}-10` ? today : `${p}-08`) : `${p}-${String(3 + Math.floor(rand() * 22)).padStart(2, "0")}`;
      await db.insert(s.expenses).values({
        orgId: org!.id,
        propertyId: pick(props).id,
        category: cat,
        amount: Math.round(((lo + rand() * (hi - lo)) * (m === 0 ? 0.22 : 1)) / 100) * 100,
        spentOn: d,
      });
    }
  }

  // Complaints
  const cx: [string, string, "open" | "in_progress" | "resolved"][] = [
    ["Plumbing", "Bathroom tap is leaking since yesterday night", "open"],
    ["Wi-Fi", "Wi-Fi keeps disconnecting on the 2nd floor after 10 PM", "in_progress"],
    ["Electrical", "Tube light in room 203 is flickering", "open"],
    ["Food", "Dinner was too spicy three days in a row, please reduce chilli", "resolved"],
    ["Cleaning", "Room not cleaned on Saturday", "resolved"],
    ["Appliance", "Geyser not heating water properly", "in_progress"],
  ];
  for (const [i, [category, description, status]] of cx.entries()) {
    const t = tenants[(i * 5) % tenants.length]!;
    await db.insert(s.complaints).values({
      orgId: org!.id,
      tenantId: t.id,
      propertyId: t.propertyId,
      category,
      description,
      status,
      createdAt: new Date(Date.now() - (i + 1) * 9 * 3600 * 1000),
      resolvedAt: status === "resolved" ? new Date(Date.now() - i * 3600 * 1000) : null,
    });
  }

  // Menus
  const menu = [
    ["Aloo paratha, curd, tea", "Rice, dal tadka, aloo gobi, roti, salad", "Chapati, paneer butter masala, jeera rice"],
    ["Idli, sambar, coconut chutney", "Rice, sambar, beans poriyal, rasam, curd", "Roti, mixed veg, dal fry, rice"],
    ["Poha, banana, tea", "Rajma chawal, roti, salad", "Chapati, egg curry / kadai paneer, rice"],
    ["Masala dosa, chutney, coffee", "Rice, dal, bhindi fry, roti, buttermilk", "Veg pulao, raita, chapati, dal"],
    ["Upma, kesari bath, tea", "Rice, chole, roti, papad", "Chapati, chicken curry / mushroom masala, rice"],
    ["Puri bhaji, tea", "Veg biryani, raita, salan", "Roti, dal makhani, jeera rice, gulab jamun"],
    ["Chole bhature, lassi", "Special thali (Sunday)", "Light dinner: khichdi, kadhi, papad"],
  ];
  for (const p of props) {
    for (const [d, [b, l, dn]] of menu.entries()) {
      await db.insert(s.menus).values({ propertyId: p.id, day: d, breakfast: b!, lunch: l!, dinner: dn! });
    }
  }

  // Meal opt-outs for today
  for (const t of tenants.slice(0, 7)) {
    await db.insert(s.mealOptOuts).values({ tenantId: t.id, onDate: today, meal: rand() > 0.5 ? "lunch" : "dinner" }).onConflictDoNothing();
  }

  await db.insert(s.announcements).values([
    { orgId: org!.id, title: "Water supply on Sunday", body: "Water will be off from 10 AM to 1 PM on Sunday for tank cleaning. Please store water on Saturday night.", createdAt: new Date(Date.now() - 2 * 86400000) },
    { orgId: org!.id, title: "Diwali dinner", body: "Special Diwali dinner on the terrace at 8 PM. Everyone is invited!", createdAt: new Date(Date.now() - 6 * 86400000) },
  ]);

  await db.insert(s.leads).values([
    { orgId: org!.id, propertyId: props[0]!.id, name: "Abhinav Tiwari", phone: "9008812345", sharing: 2, moveIn: addDays(today, 5), message: "Joining Flipkart next week, need AC double sharing", status: "new" },
    { orgId: org!.id, propertyId: props[1]!.id, name: "Neha Kulkarni", phone: "9741234567", sharing: 1, moveIn: addDays(today, 12), message: "Looking for single room, vegetarian food", status: "new" },
    { orgId: org!.id, propertyId: props[0]!.id, name: "Rakesh Gowda", phone: "9611122233", sharing: 3, moveIn: addDays(today, 3), status: "contacted" },
    { orgId: org!.id, propertyId: props[1]!.id, name: "Simran Kaur", phone: "9876501234", sharing: 2, moveIn: addDays(today, 20), status: "visited" },
  ]);

  console.log(`Demo PG loaded: ${tenants.length} tenants, ${inv} bills, today = ${today}`);
  console.log("Owner login:  demo@pgmanager.in / demo1234");
  console.log("Tenant login: 98450 12345 / PIN 1234");
  await close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
