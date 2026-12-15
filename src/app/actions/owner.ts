"use server";

import bcrypt from "bcryptjs";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { schema, type DB } from "@/db";
import { requireOwner, requireOwnerRole } from "@/lib/auth";
import { addDays, setLine, settleDeposit, periodOf } from "@/lib/billing";
import { fmtDate, normPhone, todayIST } from "@/lib/format";
import { applyElectricity, atomically, confirmPayment, editInvoice, generateInvoices, outstandingFor, recordPayment, refreshLateFees } from "@/lib/rent";
import { appUrl, templates, waLink } from "@/lib/whatsapp";
import type { ActionResult } from "@/components/client";
import { friendlyDbError } from "@/lib/db-errors";
import { safeIdNumber } from "@/lib/id";

type Ctx = Awaited<ReturnType<typeof requireOwner>>;
function done(message?: string, extra: Partial<NonNullable<ActionResult>> = {}): ActionResult {
  revalidatePath("/", "layout");
  return { ok: true, message, ...extra };
}
function err(e: unknown): ActionResult {
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
  const msg = friendlyDbError(e) ?? (e instanceof z.ZodError ? e.issues[0]!.message : e instanceof Error ? e.message : "Something went wrong");
  return { ok: false, error: msg };
}
const num = (v: FormDataEntryValue | null) => Math.round(Number(String(v ?? "").replace(/[₹,\s]/g, "")));

async function tenantOf(ctx: Ctx, id: string) {
  const [t] = await ctx.db
    .select()
    .from(schema.tenants)
    .where(and(eq(schema.tenants.id, id), eq(schema.tenants.orgId, ctx.org.id)));
  if (!t) throw new Error("Tenant not found");
  return t;
}

async function logMessage(db: DB, orgId: string, tenantId: string | null, kind: string, body: string) {
  await db.insert(schema.messages).values({ orgId, tenantId, kind, body, channel: "whatsapp_link", status: "sent" });
}

/** Logs the message and returns a wa.me link with it typed in, for the owner to tap Send. */
async function deliver(ctx: Ctx, tenant: { id: string; phone: string }, kind: string, text: string) {
  await logMessage(ctx.db, ctx.org.id, tenant.id, kind, text);
  return { ok: true, link: waLink(tenant.phone, text) };
}

/* ---------------- Rent ---------------- */

export async function generateMonth(period: string): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    if (!/^\d{4}-\d{2}$/.test(period)) throw new Error("Bad month");
    const r = await generateInvoices(ctx.db, ctx.org, period);
    await refreshLateFees(ctx.db, ctx.org, todayIST());
    return done(r.created ? `${r.created} bills created` : "All bills for this month already exist");
  } catch (e) {
    return err(e);
  }
}

export async function recordPaymentAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const tenant = await tenantOf(ctx, String(fd.get("tenantId")));
    const invoiceId = String(fd.get("invoiceId") || "") || null;
    const amount = num(fd.get("amount"));
    const kind = (String(fd.get("kind") || "rent") as "rent" | "deposit");
    if (invoiceId) {
      const [inv] = await ctx.db.select().from(schema.invoices).where(and(eq(schema.invoices.id, invoiceId), eq(schema.invoices.tenantId, tenant.id)));
      if (!inv) throw new Error("Bill not found");
      const balance = inv.total - inv.paid;
      if (amount > balance) throw new Error(`Amount is more than the balance (₹${balance})`);
    }
    const method = z.enum(["cash", "upi", "bank"]).parse(String(fd.get("method") || "cash"));
    const p = await recordPayment(ctx.db, ctx.org, {
      tenantId: tenant.id,
      invoiceId,
      amount,
      method,
      reference: String(fd.get("reference") || "") || null,
      kind,
      checkBalance: kind === "rent",
    });
    return done(`Payment of ₹${amount.toLocaleString("en-IN")} recorded · ${p.receiptNo}`, { data: { paymentId: p.id } });
  } catch (e) {
    return err(e);
  }
}

export async function confirmPaymentAction(paymentId: string): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const p = await confirmPayment(ctx.db, paymentId, ctx.org.id);
    if (!p) throw new Error("This payment was already handled");
    return done(`Confirmed · ${p.receiptNo}`);
  } catch (e) {
    return err(e);
  }
}

export async function rejectPaymentAction(paymentId: string): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    await ctx.db
      .update(schema.payments)
      .set({ status: "rejected" })
      .where(and(eq(schema.payments.id, paymentId), eq(schema.payments.orgId, ctx.org.id), eq(schema.payments.status, "verifying")));
    return done("Marked as not received");
  } catch (e) {
    return err(e);
  }
}

export async function waiveLateFee(invoiceId: string): Promise<ActionResult> {
  try {
    const ctx = await requireOwnerRole();
    const [inv] = await ctx.db.select().from(schema.invoices).where(and(eq(schema.invoices.id, invoiceId), eq(schema.invoices.orgId, ctx.org.id)));
    if (!inv) throw new Error("Bill not found");
    await editInvoice(ctx.db, inv.id, (cur) => [...cur.lines.filter((l) => l.kind !== "late_fee"), { kind: "late_fee", label: "Late fee waived", amount: 0 }]);
    return done("Late fee waived");
  } catch (e) {
    return err(e);
  }
}

export async function addCharge(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const invoiceId = String(fd.get("invoiceId"));
    const amount = num(fd.get("amount"));
    const label = String(fd.get("label") || "Other charge").slice(0, 60);
    if (!(amount > 0)) throw new Error("Enter an amount");
    const [inv] = await ctx.db.select().from(schema.invoices).where(and(eq(schema.invoices.id, invoiceId), eq(schema.invoices.orgId, ctx.org.id)));
    if (!inv) throw new Error("Bill not found");
    await editInvoice(ctx.db, inv.id, (cur) => {
      const existing = cur.lines.find((l) => l.kind === "other");
      return setLine(cur.lines, { kind: "other", label: existing ? `${existing.label}, ${label}` : label, amount: (existing?.amount ?? 0) + amount });
    });
    return done("Charge added");
  } catch (e) {
    return err(e);
  }
}

export async function sendReminder(invoiceId: string) {
  try {
    const ctx = await requireOwner();
    const [row] = await ctx.db
      .select({ inv: schema.invoices, t: schema.tenants })
      .from(schema.invoices)
      .innerJoin(schema.tenants, eq(schema.tenants.id, schema.invoices.tenantId))
      .where(and(eq(schema.invoices.id, invoiceId), eq(schema.invoices.orgId, ctx.org.id)));
    if (!row) return { ok: false, error: "Bill not found" };
    const today = todayIST();
    const text = templates.reminder({
      name: row.t.name,
      pg: ctx.org.name,
      amount: row.inv.total - row.inv.paid,
      period: row.inv.period,
      due: row.inv.dueDate,
      link: `${appUrl()}/pay/${row.inv.publicToken}`,
      overdue: row.inv.dueDate < today,
    });
    await ctx.db.update(schema.invoices).set({ lastReminderAt: new Date() }).where(eq(schema.invoices.id, invoiceId));
    const r = await deliver(ctx, row.t, "reminder", text);
    revalidatePath("/", "layout");
    return r;
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed" };
  }
}

export async function sendReceipt(paymentId: string) {
  try {
    const ctx = await requireOwner();
    const [row] = await ctx.db
      .select({ p: schema.payments, t: schema.tenants })
      .from(schema.payments)
      .innerJoin(schema.tenants, eq(schema.tenants.id, schema.payments.tenantId))
      .where(and(eq(schema.payments.id, paymentId), eq(schema.payments.orgId, ctx.org.id)));
    if (!row || row.p.status !== "confirmed") return { ok: false, error: "Receipt not ready" };
    return deliver(ctx, row.t, "receipt", templates.receipt({ name: row.t.name, pg: ctx.org.name, amount: row.p.amount, receiptNo: row.p.receiptNo ?? "", link: `${appUrl()}/receipt/${row.p.publicToken}` }));
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed" };
  }
}

/* ---------------- Tenants ---------------- */

const tenantSchema = z.object({
  name: z.string().trim().min(2, "Enter the tenant's name"),
  phone: z.string().transform(normPhone).refine((p) => p.length === 10, "Enter a 10-digit mobile number"),
  email: z.string().trim().email().optional().or(z.literal("")),
  bedId: z.string().min(1, "Choose a bed"),
  rent: z.coerce.number().int().positive("Enter the monthly rent"),
  deposit: z.coerce.number().int().min(0),
  depositPaid: z.coerce.number().int().min(0).optional(),
  moveInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the move-in date"),
  occupation: z.string().optional(),
  workplace: z.string().optional(),
  homeAddress: z.string().optional(),
  emergencyName: z.string().optional(),
  emergencyPhone: z.string().optional(),
  idType: z.string().optional(),
  idNumber: z.string().optional(),
});

async function bedIsFree(db: DB, orgId: string, bedId: string, exceptTenant?: string) {
  const rows = await db
    .select({ id: schema.tenants.id })
    .from(schema.tenants)
    .where(and(eq(schema.tenants.orgId, orgId), eq(schema.tenants.bedId, bedId), inArray(schema.tenants.status, ["onboarding", "active", "notice"])));
  return rows.every((r) => r.id === exceptTenant);
}

async function bedInOrg(db: DB, orgId: string, bedId: string) {
  const [b] = await db
    .select({ bed: schema.beds, room: schema.rooms, prop: schema.properties })
    .from(schema.beds)
    .innerJoin(schema.rooms, eq(schema.rooms.id, schema.beds.roomId))
    .innerJoin(schema.properties, eq(schema.properties.id, schema.rooms.propertyId))
    .where(and(eq(schema.beds.id, bedId), eq(schema.properties.orgId, orgId)));
  if (!b) throw new Error("Bed not found");
  return b;
}

function randomPin() {
  return String(1000 + Math.floor(Math.random() * 9000));
}

export async function addTenant(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const d = tenantSchema.parse(Object.fromEntries(fd));
    const bed = await bedInOrg(ctx.db, ctx.org.id, d.bedId);
    if (!(await bedIsFree(ctx.db, ctx.org.id, d.bedId))) throw new Error("That bed is already taken");
    const pin = randomPin();
    const [t] = await ctx.db
      .insert(schema.tenants)
      .values({
        orgId: ctx.org.id,
        propertyId: bed.prop.id,
        bedId: d.bedId,
        name: d.name,
        phone: d.phone,
        email: d.email || null,
        rent: d.rent,
        deposit: d.deposit,
        depositPaid: 0,
        moveInDate: d.moveInDate,
        occupation: d.occupation || null,
        workplace: d.workplace || null,
        homeAddress: d.homeAddress || null,
        emergencyName: d.emergencyName || null,
        emergencyPhone: d.emergencyPhone || null,
        idType: d.idType || null,
        idNumber: safeIdNumber(d.idType, d.idNumber),
        pinHash: await bcrypt.hash(pin, 10),
        status: "active",
      })
      .returning();
    if (d.depositPaid && d.depositPaid > 0) {
      await recordPayment(ctx.db, ctx.org, { tenantId: t!.id, amount: d.depositPaid, method: "upi", kind: "deposit" });
    }
    // Bill the joining month straight away if bills for it already exist.
    const p = periodOf(d.moveInDate);
    const [existing] = await ctx.db.select({ n: sql<number>`count(*)::int` }).from(schema.invoices).where(and(eq(schema.invoices.orgId, ctx.org.id), eq(schema.invoices.period, p)));
    if (existing!.n > 0 || p <= periodOf(todayIST())) await generateInvoices(ctx.db, ctx.org, p);
    return done(`${d.name} added to ${bed.room.name}-${bed.bed.label}. Tenant PIN: ${pin}`, {
      redirect: `/app/tenants/${t!.id}?pin=${pin}`,
    });
  } catch (e) {
    return err(e);
  }
}

export async function updateTenant(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const t = await tenantOf(ctx, String(fd.get("id")));
    const d = z
      .object({
        name: z.string().trim().min(2),
        phone: z.string().transform(normPhone).refine((p) => p.length === 10, "Enter a 10-digit mobile number"),
        email: z.string().trim().email().optional().or(z.literal("")),
        rent: z.coerce.number().int().positive(),
        deposit: z.coerce.number().int().min(0),
        occupation: z.string().optional(),
        workplace: z.string().optional(),
        homeAddress: z.string().optional(),
        emergencyName: z.string().optional(),
        emergencyPhone: z.string().optional(),
        idType: z.string().optional(),
        idNumber: z.string().optional(),
      })
      .parse(Object.fromEntries(fd));
    await ctx.db.update(schema.tenants).set({ ...d, email: d.email || null, idNumber: safeIdNumber(d.idType ?? t.idType, d.idNumber) }).where(eq(schema.tenants.id, t.id));
    return done("Saved");
  } catch (e) {
    return err(e);
  }
}

export async function resetTenantPin(tenantId: string): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const t = await tenantOf(ctx, tenantId);
    const pin = randomPin();
    await ctx.db.update(schema.tenants).set({ pinHash: await bcrypt.hash(pin, 10) }).where(eq(schema.tenants.id, t.id));
    return done(`New PIN for ${t.name.split(" ")[0]}: ${pin}`, { data: { pin } });
  } catch (e) {
    return err(e);
  }
}

export async function sendWelcome(tenantId: string) {
  try {
    const ctx = await requireOwner();
    const t = await tenantOf(ctx, tenantId);
    const bed = t.bedId ? await bedInOrg(ctx.db, ctx.org.id, t.bedId) : null;
    return deliver(ctx, t, "welcome", templates.welcome({ name: t.name, pg: ctx.org.name, room: bed ? `Room ${bed.room.name}, bed ${bed.bed.label}` : "—", link: `${appUrl()}/t/login` }));
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed" };
  }
}

export async function approveCheckIn(tenantId: string): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const t = await tenantOf(ctx, tenantId);
    if (t.status !== "onboarding") throw new Error("Already approved");
    await ctx.db.update(schema.tenants).set({ status: "active", kycVerified: true }).where(eq(schema.tenants.id, t.id));
    if (periodOf(t.moveInDate) <= periodOf(todayIST())) await generateInvoices(ctx.db, ctx.org, periodOf(t.moveInDate));
    return done(`${t.name} checked in`);
  } catch (e) {
    return err(e);
  }
}

export async function changeBed(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const t = await tenantOf(ctx, String(fd.get("tenantId")));
    if (t.status === "exited") throw new Error("This tenant has already moved out");
    const bedId = String(fd.get("bedId"));
    const bed = await bedInOrg(ctx.db, ctx.org.id, bedId);
    if (!(await bedIsFree(ctx.db, ctx.org.id, bedId, t.id))) throw new Error("That bed is taken");
    const rent = num(fd.get("rent")) || t.rent;
    await ctx.db.update(schema.tenants).set({ bedId, propertyId: bed.prop.id, rent }).where(eq(schema.tenants.id, t.id));
    return done(`Moved to ${bed.room.name}-${bed.bed.label}`);
  } catch (e) {
    return err(e);
  }
}

export async function giveNotice(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const t = await tenantOf(ctx, String(fd.get("tenantId")));
    if (t.status === "exited") throw new Error("This tenant has already moved out");
    const moveOut = String(fd.get("moveOutDate"));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(moveOut)) throw new Error("Choose the move-out date");
    if (moveOut < t.moveInDate) throw new Error("Move-out can't be before move-in");
    await ctx.db.update(schema.tenants).set({ status: "notice", noticeDate: todayIST(), moveOutDate: moveOut }).where(eq(schema.tenants.id, t.id));
    return done(`Notice recorded. Leaving on ${fmtDate(moveOut)}`);
  } catch (e) {
    return err(e);
  }
}

export async function cancelNotice(tenantId: string): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const t = await tenantOf(ctx, tenantId);
    if (t.status === "exited") throw new Error("This tenant has already moved out");
    await ctx.db.update(schema.tenants).set({ status: "active", noticeDate: null, moveOutDate: null }).where(eq(schema.tenants.id, t.id));
    return done("Notice withdrawn");
  } catch (e) {
    return err(e);
  }
}

/** Final settlement: deductions from the deposit, refund, and the bed becomes free. */
export async function moveOut(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwnerRole();
    const { id } = await tenantOf(ctx, String(fd.get("tenantId")));
    // Everything below is saved together, and a second tap waits here and then finds the tenant gone.
    const { t, refund } = await atomically(ctx.db, async (tx) => {
      const [t] = await tx.select().from(schema.tenants).where(eq(schema.tenants.id, id)).for("update");
      if (!t || t.status === "exited") throw new Error("This tenant has already moved out");
      const date = String(fd.get("moveOutDate") || todayIST());
      const labels = fd.getAll("dedLabel").map(String);
      const amounts = fd.getAll("dedAmount").map((v) => num(v));
      const deductions = labels
        .map((label, i) => ({ label: label.trim() || "Deduction", amount: amounts[i] || 0 }))
        .filter((d) => d.amount > 0);
      const dues = await outstandingFor(tx, t.id);
      const refund = settleDeposit(t.depositPaid, deductions, dues.total);
      if (refund > 0) {
        await recordPayment(tx, ctx.org, { tenantId: t.id, amount: refund, method: (String(fd.get("method") || "upi") as "upi"), kind: "refund", note: "Deposit refund" });
      }
      // Dues are settled from the deposit: mark those bills paid by deposit adjustment.
      let pool = Math.max(0, t.depositPaid - deductions.reduce((a, d) => a + d.amount, 0));
      for (const inv of dues.invoices) {
        const need = inv.total - inv.paid;
        const use = Math.min(need, pool);
        if (use <= 0) continue;
        pool -= use;
        await recordPayment(tx, ctx.org, { tenantId: t.id, invoiceId: inv.id, amount: use, method: "bank", kind: "rent", note: "Adjusted from deposit" });
      }
      await tx
        .update(schema.tenants)
        .set({
          status: "exited",
          moveOutDate: date,
          exitSettlement: { deductions, refund, settledAt: new Date().toISOString() },
        })
        .where(eq(schema.tenants.id, t.id));
      return { t, refund };
    });
    return done(
      refund >= 0 ? `${t.name} moved out. Refund ₹${refund.toLocaleString("en-IN")}` : `${t.name} moved out. They still owe ₹${(-refund).toLocaleString("en-IN")}`,
      { redirect: "/app/beds" },
    );
  } catch (e) {
    return err(e);
  }
}

export async function createInvite(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const bedId = String(fd.get("bedId") || "") || null;
    if (bedId) {
      await bedInOrg(ctx.db, ctx.org.id, bedId);
      if (!(await bedIsFree(ctx.db, ctx.org.id, bedId))) throw new Error("That bed is taken");
    }
    const [inv] = await ctx.db
      .insert(schema.invites)
      .values({
        orgId: ctx.org.id,
        bedId,
        rent: num(fd.get("rent")) || null,
        deposit: num(fd.get("deposit")) || null,
        moveInDate: String(fd.get("moveInDate") || "") || null,
        expiresAt: new Date(Date.now() + 7 * 86400000),
      })
      .returning();
    const link = `${appUrl()}/join/${inv!.token}`;
    return done("Check-in link ready", { data: { link, wa: waLink(String(fd.get("phone") || ""), templates.invite({ pg: ctx.org.name, link })) } });
  } catch (e) {
    return err(e);
  }
}

/* ---------------- Complaints ---------------- */

export async function setComplaintStatus(id: string, status: "open" | "in_progress" | "resolved"): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    await ctx.db
      .update(schema.complaints)
      .set({ status, resolvedAt: status === "resolved" ? new Date() : null })
      .where(and(eq(schema.complaints.id, id), eq(schema.complaints.orgId, ctx.org.id)));
    return done(status === "resolved" ? "Marked resolved" : "Updated");
  } catch (e) {
    return err(e);
  }
}

/* ---------------- Expenses ---------------- */

export async function addExpense(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const d = z
      .object({
        category: z.string().trim().min(1, "Choose a category"),
        amount: z.coerce.number().int().positive("Enter the amount"),
        spentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        propertyId: z.string().optional(),
        note: z.string().optional(),
      })
      .parse(Object.fromEntries(fd));
    await ctx.db.insert(schema.expenses).values({ ...d, orgId: ctx.org.id, propertyId: d.propertyId || null, note: d.note || null });
    return done("Expense added");
  } catch (e) {
    return err(e);
  }
}

export async function deleteExpense(id: string): Promise<ActionResult> {
  try {
    const ctx = await requireOwnerRole();
    await ctx.db.delete(schema.expenses).where(and(eq(schema.expenses.id, id), eq(schema.expenses.orgId, ctx.org.id)));
    return done("Deleted");
  } catch (e) {
    return err(e);
  }
}

/* ---------------- Food ---------------- */

export async function saveMenu(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const propertyId = String(fd.get("propertyId"));
    const [p] = await ctx.db.select().from(schema.properties).where(and(eq(schema.properties.id, propertyId), eq(schema.properties.orgId, ctx.org.id)));
    if (!p) throw new Error("Property not found");
    for (let day = 0; day < 7; day++) {
      const v = {
        breakfast: String(fd.get(`b${day}`) ?? "").slice(0, 200),
        lunch: String(fd.get(`l${day}`) ?? "").slice(0, 200),
        dinner: String(fd.get(`d${day}`) ?? "").slice(0, 200),
      };
      await ctx.db
        .insert(schema.menus)
        .values({ propertyId, day, ...v })
        .onConflictDoUpdate({ target: [schema.menus.propertyId, schema.menus.day], set: v });
    }
    return done("Menu saved");
  } catch (e) {
    return err(e);
  }
}

/* ---------------- Electricity ---------------- */

export async function saveReadings(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const period = String(fd.get("period"));
    if (!/^\d{4}-\d{2}$/.test(period)) throw new Error("Bad month");
    const roomIds = fd.getAll("roomId").map(String);
    let saved = 0;
    for (const roomId of roomIds) {
      const prevRaw = String(fd.get(`prev_${roomId}`) ?? "").trim();
      const curRaw = String(fd.get(`cur_${roomId}`) ?? "").trim();
      if (!curRaw) continue;
      const previous = num(prevRaw);
      const current = num(curRaw);
      if (current < previous) throw new Error("A current reading is lower than the previous one");
      const [ok] = await ctx.db
        .select({ id: schema.rooms.id })
        .from(schema.rooms)
        .innerJoin(schema.properties, eq(schema.properties.id, schema.rooms.propertyId))
        .where(and(eq(schema.rooms.id, roomId), eq(schema.properties.orgId, ctx.org.id)));
      if (!ok) continue;
      await ctx.db
        .insert(schema.meterReadings)
        .values({ roomId, period, previous, current })
        .onConflictDoUpdate({ target: [schema.meterReadings.roomId, schema.meterReadings.period], set: { previous, current } });
      saved++;
    }
    const r = await applyElectricity(ctx.db, ctx.org, period);
    return done(`${saved} readings saved${r.updated ? ` · ${r.updated} bills updated` : ""}`);
  } catch (e) {
    return err(e);
  }
}

/* ---------------- Leads ---------------- */

export async function setLeadStatus(id: string, status: "new" | "contacted" | "visited" | "converted" | "lost"): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    await ctx.db.update(schema.leads).set({ status }).where(and(eq(schema.leads.id, id), eq(schema.leads.orgId, ctx.org.id)));
    return done("Updated");
  } catch (e) {
    return err(e);
  }
}

/* ---------------- Announcements ---------------- */

export async function postAnnouncement(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const title = String(fd.get("title") ?? "").trim();
    const body = String(fd.get("body") ?? "").trim();
    if (!title || !body) throw new Error("Write a title and a message");
    await ctx.db.insert(schema.announcements).values({ orgId: ctx.org.id, propertyId: String(fd.get("propertyId") || "") || null, title, body });
    return done("Posted to the tenant app");
  } catch (e) {
    return err(e);
  }
}

/* ---------------- Settings ---------------- */

export async function updateOrg(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwnerRole();
    const d = z
      .object({
        name: z.string().trim().min(2),
        phone: z.string().optional(),
        email: z.string().optional(),
        address: z.string().optional(),
        upiId: z.string().trim().regex(/^[\w.\-]+@[\w]+$/, "UPI ID looks wrong (example: name@okaxis)").optional().or(z.literal("")),
        upiName: z.string().optional(),
        rentDueDay: z.coerce.number().int().min(1).max(28),
        lateFeePerDay: z.coerce.number().int().min(0),
        lateFeeGraceDays: z.coerce.number().int().min(0).max(30),
        lateFeeCap: z.coerce.number().int().min(0),
        electricityRate: z.coerce.number().min(0).transform((v) => Math.round(v * 100)),
        foodCharge: z.coerce.number().int().min(0),
        noticePeriodDays: z.coerce.number().int().min(0).max(120),
        houseRules: z.string().optional(),
        agreementTerms: z.string().optional(),
      })
      .parse(Object.fromEntries(fd));
    await ctx.db.update(schema.orgs).set({ ...d, upiId: d.upiId || null, phone: d.phone ? normPhone(d.phone) : null }).where(eq(schema.orgs.id, ctx.org.id));
    return done("Settings saved");
  } catch (e) {
    return err(e);
  }
}

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 40);
}

/** Creates a property with floors x rooms x beds in one go. */
export async function addProperty(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwnerRole();
    const d = z
      .object({
        name: z.string().trim().min(2, "Name the property"),
        area: z.string().optional(),
        city: z.string().optional(),
        address: z.string().optional(),
        gender: z.enum(["boys", "girls", "coliving"]),
        floors: z.coerce.number().int().min(0).max(20),
        roomsPerFloor: z.coerce.number().int().min(0).max(40),
        sharing: z.coerce.number().int().min(1).max(8),
        rent: z.coerce.number().int().min(0),
      })
      .parse(Object.fromEntries(fd));
    let slug = slugify(`${d.name} ${d.area ?? ""}`) || "pg";
    const [clash] = await ctx.db.select({ id: schema.properties.id }).from(schema.properties).where(eq(schema.properties.slug, slug));
    if (clash) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    const [p] = await ctx.db
      .insert(schema.properties)
      .values({ orgId: ctx.org.id, name: d.name, area: d.area || null, city: d.city || null, address: d.address || null, gender: d.gender, slug, amenities: ["Wi-Fi", "Food", "Housekeeping", "Power backup", "CCTV"] })
      .returning();
    for (let f = 1; f <= d.floors; f++) {
      for (let r = 1; r <= d.roomsPerFloor; r++) {
        const [room] = await ctx.db
          .insert(schema.rooms)
          .values({ propertyId: p!.id, name: `${f}${String(r).padStart(2, "0")}`, floor: f, sharing: d.sharing, rent: d.rent })
          .returning();
        await ctx.db.insert(schema.beds).values(Array.from({ length: d.sharing }, (_, i) => ({ roomId: room!.id, label: String.fromCharCode(65 + i) })));
      }
    }
    return done(`${d.name} created with ${d.floors * d.roomsPerFloor} rooms`);
  } catch (e) {
    return err(e);
  }
}

export async function updateProperty(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwnerRole();
    const id = String(fd.get("id"));
    const d = z
      .object({
        name: z.string().trim().min(2),
        area: z.string().optional(),
        city: z.string().optional(),
        address: z.string().optional(),
        description: z.string().optional(),
        gender: z.enum(["boys", "girls", "coliving"]),
        amenities: z.string().optional(),
        mapUrl: z.string().optional(),
      })
      .parse(Object.fromEntries(fd));
    await ctx.db
      .update(schema.properties)
      .set({
        ...d,
        listed: fd.get("listed") === "on",
        amenities: (d.amenities ?? "").split(",").map((s) => s.trim()).filter(Boolean),
      })
      .where(and(eq(schema.properties.id, id), eq(schema.properties.orgId, ctx.org.id)));
    return done("Property saved");
  } catch (e) {
    return err(e);
  }
}

export async function addRoom(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwnerRole();
    const d = z
      .object({
        propertyId: z.string(),
        name: z.string().trim().min(1, "Room number"),
        floor: z.coerce.number().int().min(0),
        sharing: z.coerce.number().int().min(1).max(8),
        rent: z.coerce.number().int().positive("Rent per bed"),
      })
      .parse(Object.fromEntries(fd));
    const [p] = await ctx.db.select().from(schema.properties).where(and(eq(schema.properties.id, d.propertyId), eq(schema.properties.orgId, ctx.org.id)));
    if (!p) throw new Error("Property not found");
    const [room] = await ctx.db.insert(schema.rooms).values({ ...d, ac: fd.get("ac") === "on" }).returning();
    await ctx.db.insert(schema.beds).values(Array.from({ length: d.sharing }, (_, i) => ({ roomId: room!.id, label: String.fromCharCode(65 + i) })));
    return done(`Room ${d.name} added`);
  } catch (e) {
    return err(e);
  }
}

export async function updateRoom(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwnerRole();
    const id = String(fd.get("id"));
    const [r] = await ctx.db
      .select({ room: schema.rooms })
      .from(schema.rooms)
      .innerJoin(schema.properties, eq(schema.properties.id, schema.rooms.propertyId))
      .where(and(eq(schema.rooms.id, id), eq(schema.properties.orgId, ctx.org.id)));
    if (!r) throw new Error("Room not found");
    const rent = num(fd.get("rent"));
    const sharing = Math.max(1, Math.min(8, num(fd.get("sharing")) || r.room.sharing));
    const beds = await ctx.db.select().from(schema.beds).where(eq(schema.beds.roomId, id));
    if (sharing > beds.length) {
      await ctx.db.insert(schema.beds).values(
        Array.from({ length: sharing - beds.length }, (_, i) => ({ roomId: id, label: String.fromCharCode(65 + beds.length + i) })),
      );
    } else if (sharing < beds.length) {
      const extra = beds.sort((a, b) => a.label.localeCompare(b.label)).slice(sharing);
      const used = await ctx.db
        .select({ id: schema.tenants.id })
        .from(schema.tenants)
        .where(and(inArray(schema.tenants.bedId, extra.map((b) => b.id)), inArray(schema.tenants.status, ["onboarding", "active", "notice"])));
      if (used.length) throw new Error("Move the tenants out of the extra beds first");
      // Keep the bed rows (history) but they no longer count: delete only beds never used.
      for (const b of extra) {
        const [hist] = await ctx.db.select({ id: schema.tenants.id }).from(schema.tenants).where(eq(schema.tenants.bedId, b.id)).limit(1);
        if (!hist) await ctx.db.delete(schema.beds).where(eq(schema.beds.id, b.id));
        else throw new Error("A removed bed has past tenants; keep it or create a new room");
      }
    }
    await ctx.db
      .update(schema.rooms)
      .set({ name: String(fd.get("name") || r.room.name), rent: rent || r.room.rent, sharing, ac: fd.get("ac") === "on" })
      .where(eq(schema.rooms.id, id));
    return done("Room saved");
  } catch (e) {
    return err(e);
  }
}

export async function addStaff(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwnerRole();
    const d = z
      .object({
        name: z.string().trim().min(2),
        email: z.string().trim().toLowerCase().email(),
        password: z.string().min(8, "Password needs 8+ characters"),
      })
      .parse(Object.fromEntries(fd));
    const [exists] = await ctx.db.select().from(schema.users).where(eq(schema.users.email, d.email));
    if (exists) throw new Error("That email already has an account");
    await ctx.db.insert(schema.users).values({ orgId: ctx.org.id, name: d.name, email: d.email, passwordHash: await bcrypt.hash(d.password, 10), role: "manager" });
    return done(`${d.name} can now sign in as manager`);
  } catch (e) {
    return err(e);
  }
}

export async function changePassword(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const ctx = await requireOwner();
    const current = String(fd.get("current") ?? "");
    const next = String(fd.get("next") ?? "");
    if (!(await bcrypt.compare(current, ctx.user.passwordHash))) throw new Error("Current password is wrong");
    if (next.length < 8) throw new Error("New password needs 8+ characters");
    await ctx.db.update(schema.users).set({ passwordHash: await bcrypt.hash(next, 10) }).where(eq(schema.users.id, ctx.user.id));
    return done("Password changed");
  } catch (e) {
    return err(e);
  }
}

export async function noticeDefault() {
  const ctx = await requireOwner();
  return addDays(todayIST(), ctx.org.noticePeriodDays);
}

export async function resetStaffPassword(userId: string): Promise<ActionResult> {
  try {
    const ctx = await requireOwnerRole();
    const [u] = await ctx.db.select().from(schema.users).where(and(eq(schema.users.id, userId), eq(schema.users.orgId, ctx.org.id)));
    if (!u || u.role !== "manager") throw new Error("Manager not found");
    const password = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
    await ctx.db.update(schema.users).set({ passwordHash: await bcrypt.hash(password, 10) }).where(eq(schema.users.id, u.id));
    return done(`New password for ${u.name}: ${password}`, { data: { pin: password } });
  } catch (e) {
    return err(e);
  }
}

export async function removeStaff(userId: string): Promise<ActionResult> {
  try {
    const ctx = await requireOwnerRole();
    const [u] = await ctx.db.select().from(schema.users).where(and(eq(schema.users.id, userId), eq(schema.users.orgId, ctx.org.id)));
    if (!u || u.role !== "manager") throw new Error("Manager not found");
    await ctx.db.delete(schema.users).where(eq(schema.users.id, u.id));
    return done(`${u.name} can no longer sign in`);
  } catch (e) {
    return err(e);
  }
}
