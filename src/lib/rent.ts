import "server-only";
import { and, eq, inArray, lte, ne, or, isNull, gte, sql, desc } from "drizzle-orm";
import type { DB } from "@/db";
import { schema } from "@/db";
import type { InvoiceLine } from "@/db/schema";
import {
  addMonths,
  daysStayed,
  dueDateFor,
  invoiceStatus,
  lateFee,
  periodEnd,
  periodStart,
  proratedRent,
  setLine,
  splitElectricity,
  sumLines,
} from "./billing";
import { fmtPeriod } from "./format";

type Org = typeof schema.orgs.$inferSelect;
type Invoice = typeof schema.invoices.$inferSelect;

/** All-or-nothing: if any step fails, none of them are saved. */
export function atomically<T>(db: DB, work: (tx: DB) => Promise<T>): Promise<T> {
  return db.transaction((tx) => work(tx as unknown as DB));
}

/** Locks one bill, then changes it, so two edits at the same moment cannot overwrite each other. */
export function editInvoice(db: DB, invoiceId: string, change: (inv: Invoice) => InvoiceLine[] | null) {
  return atomically(db, async (tx) => {
    const [inv] = await tx.select().from(schema.invoices).where(eq(schema.invoices.id, invoiceId)).for("update");
    if (!inv) return false;
    const lines = change(inv);
    if (!lines) return false;
    const total = sumLines(lines);
    await tx.update(schema.invoices).set({ lines, total, status: invoiceStatus(total, inv.paid) }).where(eq(schema.invoices.id, inv.id));
    return true;
  });
}

/** Atomic running numbers: INV-2612-0001, RCP-00001. */
export async function nextNumber(db: DB, key: string): Promise<number> {
  const rows = await db
    .insert(schema.counters)
    .values({ key, value: 1 })
    .onConflictDoUpdate({ target: schema.counters.key, set: { value: sql`${schema.counters.value} + 1` } })
    .returning({ value: schema.counters.value });
  return rows[0]!.value;
}

/** Electricity shares for every tenant, for the month the meter was read (consumption period). */
export async function electricityFor(db: DB, org: Org, consumptionPeriod: string) {
  const readings = await db
    .select({ r: schema.meterReadings, room: schema.rooms })
    .from(schema.meterReadings)
    .innerJoin(schema.rooms, eq(schema.rooms.id, schema.meterReadings.roomId))
    .innerJoin(schema.properties, eq(schema.properties.id, schema.rooms.propertyId))
    .where(and(eq(schema.meterReadings.period, consumptionPeriod), eq(schema.properties.orgId, org.id)));
  const result = new Map<string, { amount: number; units: number; room: string }>();
  for (const { r, room } of readings) {
    const units = Math.max(0, r.current - r.previous);
    const occupants = await db
      .select({ t: schema.tenants })
      .from(schema.tenants)
      .innerJoin(schema.beds, eq(schema.beds.id, schema.tenants.bedId))
      .where(
        and(
          eq(schema.beds.roomId, room.id),
          lte(schema.tenants.moveInDate, periodEnd(consumptionPeriod)),
          or(isNull(schema.tenants.moveOutDate), gte(schema.tenants.moveOutDate, periodStart(consumptionPeriod))),
          ne(schema.tenants.status, "onboarding"),
        ),
      );
    const stays = occupants.map(({ t }) => ({
      tenantId: t.id,
      days: daysStayed(consumptionPeriod, t.moveInDate, t.moveOutDate),
    }));
    const split = splitElectricity(units, org.electricityRate, stays);
    for (const s of split.shares) result.set(s.tenantId, { amount: s.amount, units, room: room.name });
  }
  return result;
}

function electricityLine(period: string, share?: { amount: number; units: number; room: string }): InvoiceLine {
  return {
    kind: "electricity",
    label: share ? `Electricity, ${fmtPeriod(addMonths(period, -1), { short: true })} (room ${share.room}: ${share.units} units)` : "Electricity",
    amount: share?.amount ?? 0,
  };
}

/** Creates this month's bills for every staying tenant. Safe to run many times. */
export async function generateInvoices(db: DB, org: Org, period: string) {
  const tenants = await db
    .select()
    .from(schema.tenants)
    .where(
      and(
        eq(schema.tenants.orgId, org.id),
        inArray(schema.tenants.status, ["active", "notice"]),
        lte(schema.tenants.moveInDate, periodEnd(period)),
        or(isNull(schema.tenants.moveOutDate), gte(schema.tenants.moveOutDate, periodStart(period))),
      ),
    );
  const existing = await db
    .select({ tenantId: schema.invoices.tenantId })
    .from(schema.invoices)
    .where(and(eq(schema.invoices.orgId, org.id), eq(schema.invoices.period, period)));
  const have = new Set(existing.map((e) => e.tenantId));
  const elec = await electricityFor(db, org, addMonths(period, -1));
  let created = 0;
  for (const t of tenants) {
    if (have.has(t.id)) continue;
    const r = proratedRent(t.rent, period, t.moveInDate, t.moveOutDate);
    if (r.amount <= 0) continue;
    let lines: InvoiceLine[] = [
      {
        kind: "rent",
        label: r.prorated ? `Rent, ${fmtPeriod(period)} (${r.stayed} of ${r.total} days)` : `Rent, ${fmtPeriod(period)}`,
        amount: r.amount,
      },
    ];
    if (org.foodCharge > 0 && t.foodOpted) {
      const food = Math.round((org.foodCharge * r.stayed) / r.total);
      lines = setLine(lines, { kind: "food", label: "Food", amount: food });
    }
    lines = setLine(lines, electricityLine(period, elec.get(t.id)));
    const n = await nextNumber(db, `inv-${period}`);
    const total = sumLines(lines);
    // Rent for a mid-month joiner is due on their move-in day, if that is after the normal due day.
    const normalDue = dueDateFor(period, org.rentDueDay);
    const due = t.moveInDate > normalDue && t.moveInDate.startsWith(period) ? t.moveInDate : normalDue;
    await db
      .insert(schema.invoices)
      .values({
        orgId: org.id,
        tenantId: t.id,
        number: `INV-${period.replace("-", "").slice(2)}-${String(n).padStart(4, "0")}`,
        period,
        lines,
        total,
        dueDate: due,
        status: "unpaid",
      })
      .onConflictDoNothing();
    created++;
  }
  return { created };
}

/** Re-applies electricity charges after meter readings change. */
export async function applyElectricity(db: DB, org: Org, consumptionPeriod: string) {
  const billPeriod = addMonths(consumptionPeriod, 1);
  const elec = await electricityFor(db, org, consumptionPeriod);
  const invs = await db
    .select()
    .from(schema.invoices)
    .where(and(eq(schema.invoices.orgId, org.id), eq(schema.invoices.period, billPeriod), ne(schema.invoices.status, "void")));
  let updated = 0;
  for (const { id, tenantId } of invs) {
    const changed = await editInvoice(db, id, (inv) => {
      const lines = setLine(inv.lines, electricityLine(billPeriod, elec.get(tenantId)));
      return sumLines(lines) === inv.total ? null : lines;
    });
    if (changed) updated++;
  }
  return { updated, billPeriod };
}

/** Adds or grows late fees on unpaid bills. Run daily (cron) and whenever the rent page opens. */
export async function refreshLateFees(db: DB, org: Org, today: string) {
  const invs = await db
    .select()
    .from(schema.invoices)
    .where(
      and(
        eq(schema.invoices.orgId, org.id),
        inArray(schema.invoices.status, ["unpaid", "partial"]),
        sql`${schema.invoices.dueDate} < ${today}`,
      ),
    );
  let changed = 0;
  for (const { id } of invs) {
    const grew = await editInvoice(db, id, (inv) => {
      if (inv.status === "paid" || inv.status === "void") return null;
      const fee = lateFee(inv.dueDate, today, { perDay: org.lateFeePerDay, graceDays: org.lateFeeGraceDays, cap: org.lateFeeCap });
      // A fee the owner waived stays waived (kept as a ₹0 "Late fee waived" line).
      if (inv.lines.some((l) => l.kind === "late_fee" && l.label.includes("waived"))) return null;
      const current = inv.lines.find((l) => l.kind === "late_fee")?.amount ?? 0;
      if (fee <= current) return null; // fees only grow
      return setLine(inv.lines, { kind: "late_fee", label: "Late fee", amount: fee });
    });
    if (grew) changed++;
  }
  return { changed };
}

/** Records money received against a bill and issues a receipt number. */
export async function recordPayment(
  db: DB,
  org: Org,
  p: {
    tenantId: string;
    invoiceId?: string | null;
    amount: number;
    method: "cash" | "upi" | "bank";
    reference?: string | null;
    status?: "verifying" | "confirmed";
    kind?: "rent" | "deposit" | "refund";
    note?: string | null;
    /** Refuse to take more than the bill's balance (checked while the bill is locked). */
    checkBalance?: boolean;
  },
) {
  if (!Number.isFinite(p.amount) || p.amount <= 0) throw new Error("Enter an amount above ₹0");
  return atomically(db, (tx) => writePayment(tx, org, p));
}

async function writePayment(db: DB, org: Org, p: Parameters<typeof recordPayment>[2]) {
  if (p.checkBalance && p.invoiceId) {
    const [inv] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, p.invoiceId)).for("update");
    if (!inv) throw new Error("Bill not found");
    const balance = inv.total - inv.paid;
    if (p.amount > balance) throw new Error(`Amount is more than the balance (₹${balance})`);
  }
  const status = p.status ?? "confirmed";
  const receiptNo =
    status === "confirmed" ? `RCP-${String(await nextNumber(db, "receipt")).padStart(5, "0")}` : null;
  const [payment] = await db
    .insert(schema.payments)
    .values({
      orgId: org.id,
      tenantId: p.tenantId,
      invoiceId: p.invoiceId ?? null,
      amount: Math.round(p.amount),
      method: p.method,
      reference: p.reference ?? null,
      status,
      kind: p.kind ?? "rent",
      receiptNo,
      note: p.note ?? null,
    })
    .returning();
  if (status === "confirmed") await applyToInvoice(db, payment!);
  if (status === "confirmed" && p.kind === "deposit") {
    await db
      .update(schema.tenants)
      .set({ depositPaid: sql`${schema.tenants.depositPaid} + ${Math.round(p.amount)}` })
      .where(eq(schema.tenants.id, p.tenantId));
  }
  return payment!;
}

async function applyToInvoice(db: DB, payment: typeof schema.payments.$inferSelect) {
  if (!payment.invoiceId || payment.kind !== "rent") return;
  const [inv] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, payment.invoiceId)).for("update");
  if (!inv) return;
  const paid = inv.paid + payment.amount;
  await db
    .update(schema.invoices)
    .set({ paid, status: invoiceStatus(inv.total, paid) })
    .where(eq(schema.invoices.id, inv.id));
}

/** Owner confirms a UPI payment that a tenant reported with a UTR number. */
export function confirmPayment(db: DB, paymentId: string, orgId: string) {
  return atomically(db, async (tx) => {
    // Locking the payment row means only the first of two "Confirm" taps gets through.
    const [p] = await tx
      .select()
      .from(schema.payments)
      .where(and(eq(schema.payments.id, paymentId), eq(schema.payments.orgId, orgId)))
      .for("update");
    if (!p || p.status !== "verifying") return null;
    const receiptNo = `RCP-${String(await nextNumber(tx, "receipt")).padStart(5, "0")}`;
    const [updated] = await tx.update(schema.payments).set({ status: "confirmed", receiptNo }).where(eq(schema.payments.id, p.id)).returning();
    await applyToInvoice(tx, updated!);
    return updated!;
  });
}

export async function outstandingFor(db: DB, tenantId: string) {
  const rows = await db
    .select()
    .from(schema.invoices)
    .where(and(eq(schema.invoices.tenantId, tenantId), inArray(schema.invoices.status, ["unpaid", "partial"])))
    .orderBy(desc(schema.invoices.period));
  return { invoices: rows, total: rows.reduce((a, i) => a + (i.total - i.paid), 0) };
}
