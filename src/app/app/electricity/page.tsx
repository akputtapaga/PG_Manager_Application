import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { schema } from "@/db";
import { getProperties } from "@/lib/queries";
import { addMonths, periodOf } from "@/lib/billing";
import { fmtPeriod, todayIST } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { saveReadings } from "@/app/actions/owner";
import { ReadingsForm } from "./form";

export const metadata = { title: "Electricity" };

export default async function Electricity({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { org, db } = await requireOwner();
  const sp = await searchParams;
  // Default: last month's consumption, billed in this month's rent.
  const period = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : addMonths(periodOf(todayIST()), -1);
  const props = await getProperties(db, org.id);
  const rooms = props.length
    ? await db
        .select({ room: schema.rooms, prop: schema.properties.name })
        .from(schema.rooms)
        .innerJoin(schema.properties, eq(schema.properties.id, schema.rooms.propertyId))
        .where(inArray(schema.rooms.propertyId, props.map((p) => p.id)))
        .orderBy(asc(schema.properties.name), asc(schema.rooms.floor), asc(schema.rooms.name))
    : [];
  const ids = rooms.map((r) => r.room.id);
  const [now, before] = ids.length
    ? await Promise.all([
        db.select().from(schema.meterReadings).where(and(eq(schema.meterReadings.period, period), inArray(schema.meterReadings.roomId, ids))),
        db.select().from(schema.meterReadings).where(and(eq(schema.meterReadings.period, addMonths(period, -1)), inArray(schema.meterReadings.roomId, ids))),
      ])
    : [[], []];

  return (
    <>
      <PageHeader
        title="Electricity"
        sub={
          <span className="flex flex-wrap items-center gap-1">
            Meter readings for
            <Link href={`/app/electricity?m=${addMonths(period, -1)}`} className="rounded-full p-1 hover:bg-sunken" aria-label="Previous month">
              <ChevronLeft className="size-4" />
            </Link>
            <span className="font-medium text-ink">{fmtPeriod(period)}</span>
            <Link href={`/app/electricity?m=${addMonths(period, 1)}`} className="rounded-full p-1 hover:bg-sunken" aria-label="Next month">
              <ChevronRight className="size-4" />
            </Link>
            · added to {fmtPeriod(addMonths(period, 1))} bills, split by days stayed
          </span>
        }
      />
      <ReadingsForm
        action={saveReadings}
        period={period}
        ratePaise={org.electricityRate}
        rooms={rooms.map(({ room, prop }) => {
          const cur = now.find((r) => r.roomId === room.id);
          const prev = before.find((r) => r.roomId === room.id);
          return {
            id: room.id,
            name: room.name,
            prop,
            previous: cur?.previous ?? prev?.current ?? null,
            current: cur?.current ?? null,
          };
        })}
      />
    </>
  );
}
