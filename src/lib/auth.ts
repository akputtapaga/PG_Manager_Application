import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

const OWNER_COOKIE = "pgm_session";
const TENANT_COOKIE = "pgm_tenant";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production" && !process.env.ALLOW_DEV_SECRET) {
      throw new Error("SESSION_SECRET must be set (32+ characters) in production.");
    }
    return new TextEncoder().encode("dev-only-secret-change-me-dev-only-secret-change-me");
  }
  return new TextEncoder().encode(s);
}

async function sign(payload: Record<string, string>) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
}

async function verify<T>(token: string | undefined): Promise<T | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload as T;
  } catch {
    return null;
  }
}

const cookieOpts = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production" && !process.env.INSECURE_COOKIES,
  path: "/",
  maxAge: MAX_AGE,
};

/* ---------- Owner / manager ---------- */

export type OwnerSession = { uid: string; orgId: string; role: "owner" | "manager" };

export async function startOwnerSession(s: OwnerSession) {
  (await cookies()).set(OWNER_COOKIE, await sign(s), cookieOpts);
}

export async function endOwnerSession() {
  (await cookies()).delete(OWNER_COOKIE);
}

/** A signed cookie is not enough: the account must still exist (removed managers lose access at once). */
export async function getOwnerSession(): Promise<OwnerSession | null> {
  const s = await verify<OwnerSession>((await cookies()).get(OWNER_COOKIE)?.value);
  if (!s) return null;
  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, s.uid)).limit(1);
  return user ? { uid: user.id, orgId: user.orgId, role: user.role } : null;
}

/** Use in every owner page and action. Redirects to /login when signed out. */
export async function requireOwner() {
  const s = await getOwnerSession();
  if (!s) redirect("/login");
  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, s.uid)).limit(1);
  if (!user) redirect("/login");
  const [org] = await db.select().from(schema.orgs).where(eq(schema.orgs.id, user.orgId)).limit(1);
  if (!org) redirect("/login");
  return { user, org, db };
}

export async function requireOwnerRole() {
  const ctx = await requireOwner();
  if (ctx.user.role !== "owner") throw new Error("Only the owner can do this.");
  return ctx;
}

/* ---------- Tenant ---------- */

export type TenantSession = { tid: string; orgId: string };

export async function startTenantSession(s: TenantSession) {
  (await cookies()).set(TENANT_COOKIE, await sign(s), cookieOpts);
}

export async function endTenantSession() {
  (await cookies()).delete(TENANT_COOKIE);
}

export async function requireTenant() {
  const s = await verify<TenantSession>((await cookies()).get(TENANT_COOKIE)?.value);
  if (!s) redirect("/t/login");
  const db = await getDb();
  const [tenant] = await db.select().from(schema.tenants).where(eq(schema.tenants.id, s.tid)).limit(1);
  if (!tenant || tenant.status === "exited") redirect("/t/login");
  const [org] = await db.select().from(schema.orgs).where(eq(schema.orgs.id, tenant.orgId)).limit(1);
  return { tenant, org: org!, db };
}

/** Like requireTenant but without redirecting. Tenants who have moved out count as signed out. */
export async function getTenantSessionSoft(): Promise<TenantSession | null> {
  const s = await verify<TenantSession>((await cookies()).get(TENANT_COOKIE)?.value);
  if (!s) return null;
  const db = await getDb();
  const [t] = await db.select().from(schema.tenants).where(eq(schema.tenants.id, s.tid)).limit(1);
  return t && t.status !== "exited" ? { tid: t.id, orgId: t.orgId } : null;
}
