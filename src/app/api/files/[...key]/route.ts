import { and, eq, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getOwnerSession, getTenantSessionSoft } from "@/lib/auth";
import { readFile } from "@/lib/storage";

/** Private files: owners see their org's files; a tenant sees only their own. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  // Only keys this app creates: <org>/<folder>/[<sub>/]<uuid>.<ext>
  if (!/^[A-Za-z0-9_-]{1,64}(\/[A-Za-z0-9_-]{1,64}){1,3}\/[0-9a-f-]{36}\.(jpg|png|webp|heic|pdf)$/.test(key)) return new Response("Not found", { status: 404 });
  const orgFolder = key.split("/")[0];
  const owner = await getOwnerSession();
  let allowed = !!owner && owner.orgId === orgFolder;
  if (!allowed) {
    const tenant = await getTenantSessionSoft();
    if (tenant && tenant.orgId === orgFolder) {
      const db = await getDb();
      const [t] = await db
        .select({ id: schema.tenants.id })
        .from(schema.tenants)
        .where(and(eq(schema.tenants.id, tenant.tid), or(eq(schema.tenants.photoKey, key), eq(schema.tenants.idDocKey, key))));
      const [c] = t ? [t] : await db.select({ id: schema.complaints.id }).from(schema.complaints).where(and(eq(schema.complaints.tenantId, tenant.tid), eq(schema.complaints.photoKey, key)));
      allowed = !!c;
    }
  }
  // Property photos are public (listing page).
  if (!allowed && /^[^/]+\/property\/[^/]+$/.test(key)) allowed = true;
  if (!allowed) return new Response("Not allowed", { status: 403 });
  const f = await readFile(key);
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(f.body), {
    headers: { "Content-Type": f.type, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
