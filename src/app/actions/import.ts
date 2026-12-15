"use server";

import bcrypt from "bcryptjs";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { schema } from "@/db";
import { requireOwnerRole } from "@/lib/auth";
import { IMPORT_COLUMNS, parseCsv, parseIndianDate } from "@/lib/csv";
import { normPhone, todayIST } from "@/lib/format";
import type { ActionResult } from "@/components/client";
import { safeIdNumber } from "@/lib/id";

/**
 * Imports existing tenants from a CSV (Excel: File > Save As > CSV).
 * Missing rooms and beds are created. Each tenant gets a random PIN (reset it from their profile to share).
 * Rows with problems are skipped and reported; nothing is half-written for a bad row.
 */
export async function importTenants(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const { org, db } = await requireOwnerRole();
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose the CSV file");
    if (file.size > 2 * 1024 * 1024) throw new Error("File is too big (2 MB max)");
    const rows = parseCsv(await file.text());
    if (rows.length < 2) throw new Error("The file has no tenant rows");
    const header = rows[0]!.map((h) => h.trim().toLowerCase());
    const col = (name: string) => header.indexOf(name.toLowerCase());
    for (const required of ["Name", "Mobile", "Property", "Room", "Rent"]) {
      if (col(required) < 0) throw new Error(`Column "${required}" is missing. Use the template.`);
    }
    const props = await db.select().from(schema.properties).where(eq(schema.properties.orgId, org.id));
    const errors: string[] = [];
    let added = 0;
    for (const [i, r] of rows.slice(1).entries()) {
      const line = i + 2;
      const get = (name: (typeof IMPORT_COLUMNS)[number]) => (col(name) >= 0 ? (r[col(name)] ?? "").trim() : "");
      const name = get("Name");
      const phone = normPhone(get("Mobile"));
      const rent = Math.round(Number(get("Rent").replace(/[₹,\s]/g, "")));
      const prop = props.find((p) => p.name.toLowerCase() === get("Property").toLowerCase());
      const roomName = get("Room");
      const bedLabel = (get("Bed") || "A").toUpperCase().slice(0, 3);
      const moveIn = get("Move-in date") ? parseIndianDate(get("Move-in date")) : todayIST();
      if (!name || phone.length !== 10) {
        errors.push(`Row ${line}: name or 10-digit mobile missing`);
        continue;
      }
      if (!prop) {
        errors.push(`Row ${line}: property "${get("Property")}" not found (create it first)`);
        continue;
      }
      if (!roomName || !(rent > 0)) {
        errors.push(`Row ${line}: room or rent missing`);
        continue;
      }
      if (!moveIn) {
        errors.push(`Row ${line}: move-in date "${get("Move-in date")}" not understood (use DD/MM/YYYY)`);
        continue;
      }
      let [room] = await db.select().from(schema.rooms).where(and(eq(schema.rooms.propertyId, prop.id), eq(schema.rooms.name, roomName)));
      if (!room) {
        const floor = Number(roomName.match(/^\d/)?.[0] ?? 0);
        [room] = await db.insert(schema.rooms).values({ propertyId: prop.id, name: roomName, floor, sharing: 1, rent }).returning();
      }
      let [bed] = await db.select().from(schema.beds).where(and(eq(schema.beds.roomId, room!.id), eq(schema.beds.label, bedLabel)));
      if (!bed) {
        [bed] = await db.insert(schema.beds).values({ roomId: room!.id, label: bedLabel }).returning();
        const count = (await db.select().from(schema.beds).where(eq(schema.beds.roomId, room!.id))).length;
        await db.update(schema.rooms).set({ sharing: count }).where(eq(schema.rooms.id, room!.id));
      }
      const taken = await db
        .select({ id: schema.tenants.id })
        .from(schema.tenants)
        .where(and(eq(schema.tenants.bedId, bed!.id), inArray(schema.tenants.status, ["onboarding", "active", "notice"])));
      if (taken.length) {
        errors.push(`Row ${line}: bed ${roomName}-${bedLabel} already has a tenant`);
        continue;
      }
      const depositPaid = Math.max(0, Math.round(Number(get("Deposit paid").replace(/[₹,\s]/g, "")) || 0));
      await db.insert(schema.tenants).values({
        orgId: org.id,
        propertyId: prop.id,
        bedId: bed!.id,
        name,
        phone,
        email: get("Email") || null,
        rent,
        deposit: depositPaid,
        depositPaid,
        moveInDate: moveIn,
        idType: get("ID type") || null,
        idNumber: safeIdNumber(get("ID type"), get("ID number")),
        emergencyName: get("Emergency contact") || null,
        emergencyPhone: get("Emergency mobile") ? normPhone(get("Emergency mobile")) : null,
        pinHash: await bcrypt.hash(String(1000 + Math.floor(Math.random() * 9000)), 8),
        status: "active",
        kycVerified: false,
        agreementSignedAt: null,
      });
      added++;
    }
    revalidatePath("/", "layout");
    if (!added && errors.length) return { ok: false, error: `Nothing imported. ${errors.slice(0, 3).join(" · ")}` };
    return {
      ok: true,
      message: `${added} ${added === 1 ? "tenant" : "tenants"} imported${errors.length ? `, ${errors.length} ${errors.length === 1 ? "row" : "rows"} skipped` : ""}`,
      data: { added, errors },
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Import failed" };
  }
}
