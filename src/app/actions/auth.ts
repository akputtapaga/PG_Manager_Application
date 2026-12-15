"use server";

import bcrypt from "bcryptjs";
import { and, eq, inArray, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { endOwnerSession, endTenantSession, startOwnerSession, startTenantSession } from "@/lib/auth";
import { normPhone } from "@/lib/format";
import type { ActionResult } from "@/components/client";
import { clearLimit, hit, isBlocked } from "@/lib/ratelimit";
import { headers } from "next/headers";
import { createHash, timingSafeEqual } from "node:crypto";

// Brute-force guard: 8 wrong tries locks that login for 15 minutes (stored in the database).
const MAX_FAILS = 8;
const LOCK_MS = 15 * 60 * 1000;
const tooMany = (key: string) => isBlocked(`login:${key}`, MAX_FAILS);
const fail = (key: string) => hit(`login:${key}`, LOCK_MS);
const succeed = (key: string) => clearLimit(`login:${key}`);

/** Caddy puts the real client IP first in X-Forwarded-For (the app itself only listens on localhost). */
async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip") || "local").trim();
}
// Across all accounts: at most 40 WRONG login attempts per IP per 15 minutes (stops guessing PINs across
// many numbers). Only failures count: a whole PG of tenants on one Wi-Fi must be able to sign in.
const IP_MAX_FAILS = 40;
async function ipBlocked() {
  return isBlocked(`login:ip:${await clientIp()}`, IP_MAX_FAILS);
}
async function ipFail() {
  await hit(`login:ip:${await clientIp()}`, LOCK_MS);
}
const same = (a: string, b: string) => {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
};

export async function ownerLogin(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (await tooMany(email)) return { ok: false, error: "Too many wrong tries. Try again in 15 minutes." };
  if (await ipBlocked()) return { ok: false, error: "Too many tries from this network. Try again in 15 minutes." };
  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    await fail(email);
    await ipFail();
    return { ok: false, error: "Email or password is wrong" };
  }
  await succeed(email);
  await startOwnerSession({ uid: user.id, orgId: user.orgId, role: user.role });
  redirect("/app");
}

const setupSchema = z.object({
  business: z.string().trim().min(2, "Enter the PG's business name"),
  name: z.string().trim().min(2, "Enter your name"),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  phone: z.string().trim().min(10, "Enter a 10-digit mobile number"),
  password: z.string().min(8, "Password needs at least 8 characters"),
  setupCode: z.string().trim().optional(),
});

/** First-run setup: creates the business and the owner account. Disabled once an owner exists. */
export async function firstRunSetup(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = setupSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message };
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.users);
  if (n > 0) return { ok: false, error: "This app is already set up. Sign in instead." };
  // A new server is reachable before its owner signs up: the setup code (printed by new-client.sh,
  // kept in .env as SETUP_CODE) makes sure only the person installing it can create the owner.
  const code = process.env.SETUP_CODE;
  if (code && !same(code, parsed.data.setupCode ?? "")) {
    await fail("setup");
    if (await tooMany("setup")) return { ok: false, error: "Too many wrong codes. Try again in 15 minutes." };
    return { ok: false, error: "That setup code is wrong. It was shown when this app was installed (also in the server's .env as SETUP_CODE)." };
  }
  const d = parsed.data;
  const [org] = await db.insert(schema.orgs).values({ name: d.business, phone: normPhone(d.phone), email: d.email, upiName: d.business }).returning();
  const [user] = await db
    .insert(schema.users)
    .values({ orgId: org!.id, name: d.name, email: d.email, phone: normPhone(d.phone), passwordHash: await bcrypt.hash(d.password, 10), role: "owner" })
    .returning();
  await startOwnerSession({ uid: user!.id, orgId: org!.id, role: "owner" });
  redirect("/app/settings/properties?welcome=1");
}

export async function logout() {
  await endOwnerSession();
  redirect("/login");
}

export async function tenantLogin(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const phone = normPhone(String(fd.get("phone") ?? ""));
  const pin = String(fd.get("pin") ?? "");
  if (phone.length !== 10) return { ok: false, error: "Enter your 10-digit mobile number" };
  if (await tooMany(`t:${phone}`)) return { ok: false, error: "Too many wrong tries. Try again in 15 minutes." };
  if (await ipBlocked()) return { ok: false, error: "Too many tries from this network. Try again in 15 minutes." };
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.tenants)
    .where(and(eq(schema.tenants.phone, phone), inArray(schema.tenants.status, ["onboarding", "active", "notice"])));
  for (const t of rows) {
    if (t.pinHash && (await bcrypt.compare(pin, t.pinHash))) {
      await succeed(`t:${phone}`);
      await startTenantSession({ tid: t.id, orgId: t.orgId });
      redirect("/t");
    }
  }
  await fail(`t:${phone}`);
  await ipFail();
  return { ok: false, error: "Mobile number or PIN is wrong. Ask your PG owner to reset your PIN." };
}

export async function tenantLogout() {
  await endTenantSession();
  redirect("/t/login");
}
