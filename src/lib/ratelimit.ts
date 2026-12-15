import "server-only";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

/**
 * Database-backed limits, so they hold on Vercel / multiple servers too.
 * Keys look like "login:owner@x.in", "login:t:9845012345", "lead:slug".
 */

/** Counts one hit; returns how many hits are in the current window. */
export async function hit(key: string, windowMs: number): Promise<number> {
  const db = await getDb();
  const until = new Date(Date.now() + windowMs);
  const [row] = await db
    .insert(schema.rateLimits)
    .values({ key, count: 1, until })
    .onConflictDoUpdate({
      target: schema.rateLimits.key,
      set: {
        count: sql`case when ${schema.rateLimits.until} < now() then 1 else ${schema.rateLimits.count} + 1 end`,
        until: sql`case when ${schema.rateLimits.until} < now() then excluded.until else ${schema.rateLimits.until} end`,
      },
    })
    .returning({ count: schema.rateLimits.count });
  return row!.count;
}

/** Throws a friendly error when a public form is used too often. */
export async function throttle(key: string, max: number, windowMs: number) {
  if ((await hit(key, windowMs)) > max) throw new Error("Too many tries. Please wait a few minutes.");
}

/** For logins: blocked after `max` failures inside the window. */
export async function isBlocked(key: string, max: number) {
  const db = await getDb();
  const [row] = await db
    .select({ count: schema.rateLimits.count })
    .from(schema.rateLimits)
    .where(and(eq(schema.rateLimits.key, key), gt(schema.rateLimits.until, new Date())));
  return (row?.count ?? 0) >= max;
}

export async function clearLimit(key: string) {
  const db = await getDb();
  await db.delete(schema.rateLimits).where(eq(schema.rateLimits.key, key));
}

/** Housekeeping, called by the daily cron. */
export async function purgeExpiredLimits() {
  const db = await getDb();
  await db.delete(schema.rateLimits).where(lt(schema.rateLimits.until, new Date(Date.now() - 86400000)));
}
