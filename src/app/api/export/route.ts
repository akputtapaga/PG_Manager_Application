import { and, asc, eq, gte, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getOwnerSession } from "@/lib/auth";
import { periodEnd, periodStart } from "@/lib/billing";

/** CSV exports that open straight in Excel / Google Sheets (with a BOM so ₹ shows correctly). */
function csv(rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    // Neutralise spreadsheet formulas in user-entered text.
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
}

export async function GET(req: Request) {
  const s = await getOwnerSession();
  if (!s) return new Response("Sign in first", { status: 401 });
  const url = new URL(req.url);
  const type = url.searchParams.get("type");
  const m = url.searchParams.get("m") ?? "";
  const db = await getDb();
  let rows: (string | number | null)[][] = [];
  if (type === "payments" && /^\d{4}-\d{2}$/.test(m)) {
    const data = await db
      .select({ p: schema.payments, t: schema.tenants })
      .from(schema.payments)
      .innerJoin(schema.tenants, eq(schema.tenants.id, schema.payments.tenantId))
      .where(
        and(
          eq(schema.payments.orgId, s.orgId),
          gte(schema.payments.paidAt, new Date(`${periodStart(m)}T00:00:00+05:30`)),
          lte(schema.payments.paidAt, new Date(`${periodEnd(m)}T23:59:59+05:30`)),
        ),
      )
      .orderBy(asc(schema.payments.paidAt));
    rows = [["Date", "Receipt", "Tenant", "Phone", "Type", "Method", "Reference", "Status", "Amount (₹)"]];
    for (const { p, t } of data)
      rows.push([p.paidAt.toISOString().slice(0, 10), p.receiptNo, t.name, t.phone, p.kind, p.method, p.reference, p.status, p.amount]);
  } else if (type === "bills" && /^\d{4}-\d{2}$/.test(m)) {
    const data = await db
      .select({ i: schema.invoices, t: schema.tenants })
      .from(schema.invoices)
      .innerJoin(schema.tenants, eq(schema.tenants.id, schema.invoices.tenantId))
      .where(and(eq(schema.invoices.orgId, s.orgId), eq(schema.invoices.period, m)))
      .orderBy(asc(schema.tenants.name));
    rows = [["Bill", "Tenant", "Phone", "Rent", "Electricity", "Food", "Late fee", "Other", "Total", "Paid", "Balance", "Due date", "Status"]];
    for (const { i, t } of data) {
      const k = (kind: string) => i.lines.find((l) => l.kind === kind)?.amount ?? 0;
      rows.push([i.number, t.name, t.phone, k("rent"), k("electricity"), k("food"), k("late_fee"), k("other"), i.total, i.paid, i.total - i.paid, i.dueDate, i.status]);
    }
  } else if (type === "tenants") {
    const data = await db
      .select({ t: schema.tenants, room: schema.rooms.name, bed: schema.beds.label })
      .from(schema.tenants)
      .leftJoin(schema.beds, eq(schema.beds.id, schema.tenants.bedId))
      .leftJoin(schema.rooms, eq(schema.rooms.id, schema.beds.roomId))
      .where(eq(schema.tenants.orgId, s.orgId))
      .orderBy(asc(schema.tenants.name));
    rows = [["Name", "Phone", "Email", "Room", "Bed", "Status", "Rent", "Deposit paid", "Move in", "Move out", "Work / college", "ID type", "Emergency contact"]];
    for (const { t, room, bed } of data)
      rows.push([t.name, t.phone, t.email, room, bed, t.status, t.rent, t.depositPaid, t.moveInDate, t.moveOutDate, t.workplace, t.idType, [t.emergencyName, t.emergencyPhone].filter(Boolean).join(" ")]);
  } else {
    return new Response("Unknown export", { status: 400 });
  }
  return new Response(csv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${type}${m ? `-${m}` : ""}.csv"`,
    },
  });
}
