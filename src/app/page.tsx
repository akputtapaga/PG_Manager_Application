import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getOwnerSession, getTenantSessionSoft } from "@/lib/auth";

export default async function Home() {
  if (await getOwnerSession()) redirect("/app");
  if (await getTenantSessionSoft()) redirect("/t");
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.users);
  redirect(n === 0 ? "/setup" : "/login");
}
