import { getDb, schema } from "@/db";
import { periodOf } from "@/lib/billing";
import { todayIST } from "@/lib/format";
import { generateInvoices, refreshLateFees } from "@/lib/rent";
import { purgeExpiredLimits } from "@/lib/ratelimit";
import { createHash, timingSafeEqual } from "node:crypto";

const safeEqual = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

/**
 * Daily automation. Call once a day (Vercel Cron, cron-job.org, or crontab):
 *   GET /api/cron  with header  Authorization: Bearer <CRON_SECRET>
 * - creates this month's bills
 * - adds late fees
 * Reminders are sent by the owner from the Rent page (one tap each on WhatsApp).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!secret || !auth || !safeEqual(auth, `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  const db = await getDb();
  const today = todayIST();
  const period = periodOf(today);
  const orgs = await db.select().from(schema.orgs);
  const report: Record<string, unknown>[] = [];
  for (const org of orgs) {
    const gen = await generateInvoices(db, org, period);
    const late = await refreshLateFees(db, org, today);
    report.push({ org: org.name, billsCreated: gen.created, lateFeesUpdated: late.changed });
  }
  await purgeExpiredLimits();
  return Response.json({ ok: true, today, report });
}
