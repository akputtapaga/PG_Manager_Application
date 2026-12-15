"use server";

import bcrypt from "bcryptjs";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireTenant, startTenantSession } from "@/lib/auth";
import { addDays } from "@/lib/billing";
import { normPhone, todayIST } from "@/lib/format";
import { atomically, recordPayment } from "@/lib/rent";
import { friendlyDbError } from "@/lib/db-errors";
import { isAadhaar, safeIdNumber } from "@/lib/id";
import { saveFile, UploadError } from "@/lib/storage";
import type { ActionResult } from "@/components/client";
import { throttle as dbThrottle } from "@/lib/ratelimit";

function err(e: unknown): ActionResult {
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
  const known = friendlyDbError(e);
  if (known) return { ok: false, error: known };
  if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]!.message };
  if (e instanceof UploadError || e instanceof Error) return { ok: false, error: e.message };
  return { ok: false, error: "Something went wrong" };
}

/* Public forms are throttled in the database (works across servers). */
const throttle = (key: string, max = 6, windowMs = 10 * 60 * 1000) => dbThrottle(`form:${key}`, max, windowMs);

/* ---------------- Tenant app ---------------- */

export async function raiseComplaint(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const { tenant, db } = await requireTenant();
    const category = z.string().min(1).parse(fd.get("category"));
    const description = z.string().trim().min(5, "Describe the problem in a few words").max(500).parse(fd.get("description"));
    const photo = fd.get("photo");
    let photoKey: string | null = null;
    if (photo instanceof File && photo.size > 0) photoKey = await saveFile(photo, `${tenant.orgId}/complaints`);
    await db.insert(schema.complaints).values({ orgId: tenant.orgId, tenantId: tenant.id, propertyId: tenant.propertyId, category, description, photoKey });
    revalidatePath("/", "layout");
    return { ok: true, message: "Complaint sent. You'll see updates here." };
  } catch (e) {
    return err(e);
  }
}

export async function toggleMeal(date: string, meal: "breakfast" | "lunch" | "dinner", skip: boolean): Promise<ActionResult> {
  try {
    const { tenant, db } = await requireTenant();
    const today = todayIST();
    if (date < today || date > addDays(today, 7)) throw new Error("Pick today or the next 7 days");
    if (skip) {
      await db.insert(schema.mealOptOuts).values({ tenantId: tenant.id, onDate: date, meal }).onConflictDoNothing();
    } else {
      await db
        .delete(schema.mealOptOuts)
        .where(and(eq(schema.mealOptOuts.tenantId, tenant.id), eq(schema.mealOptOuts.onDate, date), eq(schema.mealOptOuts.meal, meal)));
    }
    revalidatePath("/", "layout");
    return { ok: true, message: skip ? `Skipping ${meal}. Thanks for telling the kitchen!` : `${meal[0]!.toUpperCase()}${meal.slice(1)} is back on` };
  } catch (e) {
    return err(e);
  }
}

export async function tenantGiveNotice(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const { tenant, org, db } = await requireTenant();
    if (tenant.status !== "active") throw new Error("Notice already given");
    const date = String(fd.get("moveOutDate"));
    const min = addDays(todayIST(), 1);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < min) throw new Error("Choose a date after today");
    await db.update(schema.tenants).set({ status: "notice", noticeDate: todayIST(), moveOutDate: date }).where(eq(schema.tenants.id, tenant.id));
    revalidatePath("/", "layout");
    const short = date < addDays(todayIST(), org.noticePeriodDays);
    return { ok: true, message: short ? `Notice sent. Note: the notice period is ${org.noticePeriodDays} days.` : "Notice sent to the owner" };
  } catch (e) {
    return err(e);
  }
}

export async function changeOwnPin(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const { tenant, db } = await requireTenant();
    const pin = String(fd.get("pin") ?? "");
    if (!/^\d{4}$/.test(pin)) throw new Error("PIN must be 4 digits");
    await db.update(schema.tenants).set({ pinHash: await bcrypt.hash(pin, 10) }).where(eq(schema.tenants.id, tenant.id));
    return { ok: true, message: "PIN changed" };
  } catch (e) {
    return err(e);
  }
}

/* ---------------- Public pay page ---------------- */

export async function reportUpiPayment(token: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    await throttle(`pay:${token}`);
    const db = await getDb();
    const [inv] = await db.select().from(schema.invoices).where(eq(schema.invoices.publicToken, token));
    if (!inv || inv.status === "paid" || inv.status === "void") throw new Error("This bill is already settled");
    const utr = String(fd.get("utr") ?? "").replace(/\s/g, "");
    if (!/^[A-Za-z0-9]{8,22}$/.test(utr)) throw new Error("Enter the 12-digit UPI reference (UTR) from your payment app");
    const amount = Math.round(Number(String(fd.get("amount") ?? "").replace(/[₹,\s]/g, "")));
    const balance = inv.total - inv.paid;
    if (!(amount > 0) || amount > balance) throw new Error(`Enter an amount up to ₹${balance}`);
    const [pending] = await db
      .select()
      .from(schema.payments)
      .where(and(eq(schema.payments.invoiceId, inv.id), eq(schema.payments.status, "verifying")));
    if (pending) throw new Error("A payment for this bill is already waiting for the owner's check");
    const [org] = await db.select().from(schema.orgs).where(eq(schema.orgs.id, inv.orgId));
    await recordPayment(db, org!, { tenantId: inv.tenantId, invoiceId: inv.id, amount, method: "upi", reference: utr, status: "verifying" });
    revalidatePath("/", "layout");
    return { ok: true, message: "Thanks! The owner will confirm and you'll get a receipt." };
  } catch (e) {
    return err(e);
  }
}

/* ---------------- Self check-in (public, by invite token) ---------------- */

const joinSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name"),
  phone: z.string().transform(normPhone).refine((p) => p.length === 10, "Enter your 10-digit mobile number"),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  dob: z.string().optional(),
  occupation: z.string().optional(),
  workplace: z.string().trim().min(2, "Enter your company or college"),
  homeAddress: z.string().trim().min(5, "Enter your home address"),
  emergencyName: z.string().trim().min(2, "Enter an emergency contact"),
  emergencyPhone: z.string().transform(normPhone).refine((p) => p.length === 10, "Enter the emergency contact's mobile"),
  idType: z.string().min(1),
  idNumber: z.string().trim().min(4, "Enter your ID number"),
  maskedId: z.string().optional(),
  pin: z.string().regex(/^\d{4}$/, "Choose a 4-digit PIN"),
  signature: z.string().startsWith("data:image/png;base64,", "Please sign the agreement").max(300_000, "Signature too large, please sign again"),
  agree: z.literal("on", { message: "Please accept the agreement" }),
});

export async function completeCheckIn(token: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    await throttle(`join:${token}`, 8);
    const db = await getDb();
    const [inv] = await db
      .select()
      .from(schema.invites)
      .where(and(eq(schema.invites.token, token), isNull(schema.invites.usedByTenantId), gt(schema.invites.expiresAt, new Date())));
    if (!inv) throw new Error("This check-in link has expired or was already used. Ask the PG for a new one.");
    const d = joinSchema.parse(Object.fromEntries(fd));
    if (isAadhaar(d.idType) && d.maskedId !== "on") throw new Error("Upload a masked Aadhaar (only the last 4 digits visible) and tick the box");
    const idDoc = fd.get("idDoc");
    const selfie = fd.get("selfie");
    if (!(idDoc instanceof File) || idDoc.size === 0) throw new Error("Upload a photo of your ID");
    if (!(selfie instanceof File) || selfie.size === 0) throw new Error("Take a selfie");
    if (inv.bedId) {
      const taken = await db
        .select({ id: schema.tenants.id })
        .from(schema.tenants)
        .where(and(eq(schema.tenants.bedId, inv.bedId), inArray(schema.tenants.status, ["onboarding", "active", "notice"])));
      if (taken.length) throw new Error("Sorry, this bed was just taken. Please contact the PG.");
    }
    const [bedRow] = inv.bedId
      ? await db.select({ room: schema.rooms }).from(schema.beds).innerJoin(schema.rooms, eq(schema.rooms.id, schema.beds.roomId)).where(eq(schema.beds.id, inv.bedId))
      : [];
    const idDocKey = await saveFile(idDoc, `${inv.orgId}/kyc`);
    const photoKey = await saveFile(selfie, `${inv.orgId}/kyc`);
    const rent = inv.rent ?? bedRow?.room.rent ?? 0;
    const t = await atomically(db, async (tx) => {
      const [open] = await tx.select().from(schema.invites).where(eq(schema.invites.id, inv.id)).for("update");
      if (!open || open.usedByTenantId) throw new Error("This check-in link was already used. Ask the PG for a new one.");
      const [t] = await tx
        .insert(schema.tenants)
        .values({
          orgId: inv.orgId,
          propertyId: bedRow?.room.propertyId ?? null,
          bedId: inv.bedId,
          name: d.name,
          phone: d.phone,
          email: d.email || null,
          dob: d.dob || null,
          occupation: d.occupation || null,
          workplace: d.workplace,
          homeAddress: d.homeAddress,
          emergencyName: d.emergencyName,
          emergencyPhone: d.emergencyPhone,
          idType: d.idType,
          idNumber: safeIdNumber(d.idType, d.idNumber),
          idDocKey,
          photoKey,
          pinHash: await bcrypt.hash(d.pin, 10),
          status: "onboarding",
          rent,
          deposit: inv.deposit ?? rent * 2,
          moveInDate: inv.moveInDate ?? todayIST(),
          signatureDataUrl: d.signature,
          agreementSignedAt: new Date(),
        })
        .returning();
      await tx.update(schema.invites).set({ usedByTenantId: t!.id }).where(eq(schema.invites.id, inv.id));
      return t!;
    });
    await startTenantSession({ tid: t.id, orgId: inv.orgId });
    return { ok: true, message: "Check-in complete!", redirect: "/t?welcome=1" };
  } catch (e) {
    return err(e);
  }
}

/* ---------------- Public listing enquiry ---------------- */

export async function submitLead(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    await throttle(`lead:${slug}`, 20, 60 * 60 * 1000);
    if (String(fd.get("website") ?? "")) return { ok: true, message: "Thanks!" }; // honeypot
    const db = await getDb();
    const [p] = await db.select().from(schema.properties).where(eq(schema.properties.slug, slug));
    if (!p || !p.listed) throw new Error("This listing is not available");
    const d = z
      .object({
        name: z.string().trim().min(2, "Enter your name"),
        phone: z.string().transform(normPhone).refine((x) => x.length === 10, "Enter a 10-digit mobile number"),
        sharing: z.coerce.number().int().min(0).max(8).optional(),
        moveIn: z.string().optional(),
        message: z.string().max(500).optional(),
      })
      .parse(Object.fromEntries(fd));
    await db.insert(schema.leads).values({
      orgId: p.orgId,
      propertyId: p.id,
      name: d.name,
      phone: d.phone,
      sharing: d.sharing || null,
      moveIn: d.moveIn || null,
      message: d.message || null,
    });
    return { ok: true, message: "Thanks! The PG will call you shortly." };
  } catch (e) {
    return err(e);
  }
}
