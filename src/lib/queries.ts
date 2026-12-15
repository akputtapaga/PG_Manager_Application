import "server-only";
import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { schema } from "@/db";
import { addMonths, periodEnd, periodStart, daysBetween, type BedState } from "./billing";

export async function getProperties(db: DB, orgId: string) {
  return db.select().from(schema.properties).where(eq(schema.properties.orgId, orgId)).orderBy(asc(schema.properties.createdAt));
}

export type BedCell = {
  bedId: string;
  label: string;
  state: BedState;
  notice: boolean;
  tenant?: {
    id: string;
    name: string;
    phone: string;
    rent: number;
    status: string;
    moveOutDate: string | null;
    balance: number;
    photoKey: string | null;
    openInvoice: { id: string; balance: number; period: string; dueDate: string } | null;
  };
};
export type RoomCell = {
  id: string;
  name: string;
  floor: number;
  sharing: number;
  rent: number;
  ac: boolean;
  beds: BedCell[];
};

/** Floors -> rooms -> beds, each bed coloured by its tenant's rent status this month. */
export async function getBedMap(db: DB, orgId: string, propertyId: string, period: string, today: string) {
  const rooms = await db
    .select()
    .from(schema.rooms)
    .where(eq(schema.rooms.propertyId, propertyId))
    .orderBy(asc(schema.rooms.floor), asc(schema.rooms.name));
  const roomIds = rooms.map((r) => r.id);
  const beds = roomIds.length
    ? await db.select().from(schema.beds).where(inArray(schema.beds.roomId, roomIds)).orderBy(asc(schema.beds.label))
    : [];
  const tenants = await db
    .select()
    .from(schema.tenants)
    .where(and(eq(schema.tenants.orgId, orgId), inArray(schema.tenants.status, ["onboarding", "active", "notice"])));
  const invs = await db
    .select()
    .from(schema.invoices)
    .where(and(eq(schema.invoices.orgId, orgId), inArray(schema.invoices.status, ["unpaid", "partial"]), lte(schema.invoices.period, period)));
  const byTenant = new Map<string, typeof invs>();
  for (const i of invs) byTenant.set(i.tenantId, [...(byTenant.get(i.tenantId) ?? []), i]);
  const tenantByBed = new Map(tenants.filter((t) => t.bedId).map((t) => [t.bedId!, t]));

  const out: RoomCell[] = rooms.map((r) => ({
    id: r.id,
    name: r.name,
    floor: r.floor,
    sharing: r.sharing,
    rent: r.rent,
    ac: r.ac,
    beds: beds
      .filter((b) => b.roomId === r.id)
      .map((b) => {
        const t = tenantByBed.get(b.id);
        if (!t) return { bedId: b.id, label: b.label, state: "vacant" as const, notice: false };
        const mine = byTenant.get(t.id) ?? [];
        const open = mine.filter((i) => i.status !== "paid").sort((a, b) => a.period.localeCompare(b.period));
        const balance = open.reduce((a, i) => a + i.total - i.paid, 0);
        let state: BedState = "paid";
        if (t.status === "onboarding") state = "onboarding";
        else if (open.some((i) => i.dueDate < today)) state = "overdue";
        else if (open.length) state = "due";
        return {
          bedId: b.id,
          label: b.label,
          state,
          notice: t.status === "notice",
          tenant: {
            id: t.id,
            name: t.name,
            phone: t.phone,
            rent: t.rent,
            status: t.status,
            moveOutDate: t.moveOutDate,
            balance,
            photoKey: t.photoKey,
            openInvoice: open[0] ? { id: open[0].id, balance: open[0].total - open[0].paid, period: open[0].period, dueDate: open[0].dueDate } : null,
          },
        };
      }),
  }));
  return out;
}

export async function getDashboard(db: DB, orgId: string, period: string, today: string) {
  const invs = await db
    .select()
    .from(schema.invoices)
    .where(and(eq(schema.invoices.orgId, orgId), eq(schema.invoices.period, period), sql`${schema.invoices.status} <> 'void'`));
  const billed = invs.reduce((a, i) => a + i.total, 0);
  const collected = invs.reduce((a, i) => a + Math.min(i.paid, i.total), 0);
  const overdueInvs = await db
    .select({ inv: schema.invoices, t: schema.tenants })
    .from(schema.invoices)
    .innerJoin(schema.tenants, eq(schema.tenants.id, schema.invoices.tenantId))
    .where(
      and(
        eq(schema.invoices.orgId, orgId),
        inArray(schema.invoices.status, ["unpaid", "partial"]),
        sql`${schema.invoices.dueDate} < ${today}`,
      ),
    )
    .orderBy(asc(schema.invoices.dueDate));
  const overdue = overdueInvs.map(({ inv, t }) => ({
    invoiceId: inv.id,
    tenantId: t.id,
    name: t.name,
    phone: t.phone,
    balance: inv.total - inv.paid,
    daysLate: daysBetween(inv.dueDate, today),
    period: inv.period,
    token: inv.publicToken,
    dueDate: inv.dueDate,
  }));

  const [{ beds: totalBeds }] = await db
    .select({ beds: sql<number>`count(*)::int` })
    .from(schema.beds)
    .innerJoin(schema.rooms, eq(schema.rooms.id, schema.beds.roomId))
    .innerJoin(schema.properties, eq(schema.properties.id, schema.rooms.propertyId))
    .where(eq(schema.properties.orgId, orgId));
  const living = await db
    .select()
    .from(schema.tenants)
    .where(and(eq(schema.tenants.orgId, orgId), inArray(schema.tenants.status, ["onboarding", "active", "notice"])));
  const occupied = living.filter((t) => t.bedId).length;
  const leaving = living
    .filter((t) => t.status === "notice" && t.moveOutDate)
    .sort((a, b) => a.moveOutDate!.localeCompare(b.moveOutDate!));
  const onboarding = living.filter((t) => t.status === "onboarding");

  const verifying = await db
    .select({ p: schema.payments, t: schema.tenants })
    .from(schema.payments)
    .innerJoin(schema.tenants, eq(schema.tenants.id, schema.payments.tenantId))
    .where(and(eq(schema.payments.orgId, orgId), eq(schema.payments.status, "verifying")))
    .orderBy(desc(schema.payments.paidAt));

  const [{ open: openComplaints }] = await db
    .select({ open: sql<number>`count(*)::int` })
    .from(schema.complaints)
    .where(and(eq(schema.complaints.orgId, orgId), inArray(schema.complaints.status, ["open", "in_progress"])));

  const [{ n: newLeads }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.leads)
    .where(and(eq(schema.leads.orgId, orgId), eq(schema.leads.status, "new")));

  // Last 6 months: rent collected (by payment date) vs expenses.
  const from = addMonths(period, -5);
  const pay = await db
    .select({ m: sql<string>`to_char(${schema.payments.paidAt} at time zone 'Asia/Kolkata', 'YYYY-MM')`, s: sql<number>`sum(${schema.payments.amount})::int` })
    .from(schema.payments)
    .where(
      and(
        eq(schema.payments.orgId, orgId),
        eq(schema.payments.status, "confirmed"),
        eq(schema.payments.kind, "rent"),
        gte(schema.payments.paidAt, new Date(`${periodStart(from)}T00:00:00+05:30`)),
      ),
    )
    .groupBy(sql`1`);
  const exp = await db
    .select({ m: sql<string>`to_char(${schema.expenses.spentOn}, 'YYYY-MM')`, s: sql<number>`sum(${schema.expenses.amount})::int` })
    .from(schema.expenses)
    .where(and(eq(schema.expenses.orgId, orgId), gte(schema.expenses.spentOn, periodStart(from)), lte(schema.expenses.spentOn, periodEnd(period))))
    .groupBy(sql`1`);
  const series = Array.from({ length: 6 }, (_, i) => {
    const m = addMonths(from, i);
    return {
      period: m,
      income: pay.find((p) => p.m === m)?.s ?? 0,
      expenses: exp.find((e) => e.m === m)?.s ?? 0,
    };
  });

  const recent = await db
    .select({ p: schema.payments, t: schema.tenants })
    .from(schema.payments)
    .innerJoin(schema.tenants, eq(schema.tenants.id, schema.payments.tenantId))
    .where(and(eq(schema.payments.orgId, orgId), eq(schema.payments.status, "confirmed")))
    .orderBy(desc(schema.payments.paidAt))
    .limit(6);

  return {
    billed,
    collected,
    pending: billed - collected,
    invoicesCount: invs.length,
    paidCount: invs.filter((i) => i.status === "paid").length,
    overdue,
    overdueTotal: overdue.reduce((a, o) => a + o.balance, 0),
    totalBeds,
    occupied,
    vacant: totalBeds - occupied,
    leaving,
    onboarding,
    verifying,
    openComplaints,
    newLeads,
    series,
    recent,
    depositsHeld: living.reduce((a, t) => a + t.depositPaid, 0),
  };
}

/** All beds with nobody living in them, labelled "Boys PG · 203-A". */
export async function getVacantBeds(db: DB, orgId: string) {
  const rows = await db
    .select({ bed: schema.beds, room: schema.rooms, prop: schema.properties })
    .from(schema.beds)
    .innerJoin(schema.rooms, eq(schema.rooms.id, schema.beds.roomId))
    .innerJoin(schema.properties, eq(schema.properties.id, schema.rooms.propertyId))
    .where(eq(schema.properties.orgId, orgId))
    .orderBy(asc(schema.properties.name), asc(schema.rooms.floor), asc(schema.rooms.name), asc(schema.beds.label));
  const taken = await db
    .select({ bedId: schema.tenants.bedId })
    .from(schema.tenants)
    .where(and(eq(schema.tenants.orgId, orgId), inArray(schema.tenants.status, ["onboarding", "active", "notice"])));
  const used = new Set(taken.map((t) => t.bedId));
  return rows
    .filter((r) => !used.has(r.bed.id))
    .map((r) => ({
      id: r.bed.id,
      label: `${r.prop.name} · ${r.room.name}-${r.bed.label}${r.room.ac ? " (AC)" : ""}`,
      rent: r.room.rent,
      propertyId: r.prop.id,
    }));
}

export async function bedLabel(db: DB, bedId: string | null) {
  if (!bedId) return null;
  const [r] = await db
    .select({ bed: schema.beds, room: schema.rooms, prop: schema.properties })
    .from(schema.beds)
    .innerJoin(schema.rooms, eq(schema.rooms.id, schema.beds.roomId))
    .innerJoin(schema.properties, eq(schema.properties.id, schema.rooms.propertyId))
    .where(eq(schema.beds.id, bedId));
  return r ? { room: r.room.name, bed: r.bed.label, property: r.prop.name, propertyId: r.prop.id, ac: r.room.ac, sharing: r.room.sharing } : null;
}
