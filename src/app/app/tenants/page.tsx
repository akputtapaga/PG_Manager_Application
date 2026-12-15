import Link from "next/link";
import { and, asc, eq, ilike, inArray, or } from "drizzle-orm";
import { Search, Users } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { schema } from "@/db";
import { fmtDate, inr } from "@/lib/format";
import { Avatar, Card, Chip, Empty, LinkButton, PageHeader, cx } from "@/components/ui";

export const metadata = { title: "Tenants" };

const tabs = [
  ["living", "Living here", ["active", "notice"]],
  ["leaving", "Leaving", ["notice"]],
  ["checkin", "Check-in", ["onboarding"]],
  ["past", "Past", ["exited"]],
] as const;

export default async function Tenants({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const { org, db } = await requireOwner();
  const sp = await searchParams;
  const tab = tabs.find(([k]) => k === sp.tab) ?? tabs[0];
  const q = (sp.q ?? "").trim();
  const rows = await db
    .select({ t: schema.tenants, room: schema.rooms.name, bed: schema.beds.label, prop: schema.properties.name })
    .from(schema.tenants)
    .leftJoin(schema.beds, eq(schema.beds.id, schema.tenants.bedId))
    .leftJoin(schema.rooms, eq(schema.rooms.id, schema.beds.roomId))
    .leftJoin(schema.properties, eq(schema.properties.id, schema.rooms.propertyId))
    .where(
      and(
        eq(schema.tenants.orgId, org.id),
        inArray(schema.tenants.status, [...tab[2]]),
        q ? or(ilike(schema.tenants.name, `%${q}%`), ilike(schema.tenants.phone, `%${q.replace(/\D/g, "") || q}%`), ilike(schema.rooms.name, `%${q}%`)) : undefined,
      ),
    )
    .orderBy(asc(schema.tenants.name));
  const balances = await db
    .select({ tenantId: schema.invoices.tenantId, total: schema.invoices.total, paid: schema.invoices.paid })
    .from(schema.invoices)
    .where(and(eq(schema.invoices.orgId, org.id), inArray(schema.invoices.status, ["unpaid", "partial"])));
  const bal = new Map<string, number>();
  for (const b of balances) bal.set(b.tenantId, (bal.get(b.tenantId) ?? 0) + b.total - b.paid);

  return (
    <>
      <PageHeader
        title="Tenants"
        sub={`${rows.length} ${tab[1].toLowerCase()}`}
        actions={
          <LinkButton href="/app/tenants/new" variant="primary">
            Add tenant
          </LinkButton>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex w-fit gap-1 rounded-full bg-sunken p-1">
          {tabs.map(([k, label]) => (
            <Link
              key={k}
              href={`/app/tenants?tab=${k}`}
              className={cx("rounded-full px-3.5 py-1.5 text-[13.5px]", tab[0] === k ? "bg-paper font-medium shadow-subtle" : "text-graphite hover:text-ink")}
            >
              {label}
            </Link>
          ))}
        </div>
        <form className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <input type="hidden" name="tab" value={tab[0]} />
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint" />
          <input
            name="q"
            defaultValue={q}
            placeholder="Name, phone or room"
            className="h-10 w-full rounded-full border border-stone-strong bg-paper pr-4 pl-10 text-[14px] outline-none focus:border-accent focus:ring-4 focus:ring-accent/15"
          />
        </form>
      </div>
      {rows.length === 0 ? (
        <Empty icon={<Users className="size-8" />} title={q ? "No match" : "Nobody here yet"} body={q ? "Try another name or room number." : undefined} />
      ) : (
        <Card className="divide-y divide-stone">
          {rows.map(({ t, room, bed, prop }) => {
            const b = bal.get(t.id) ?? 0;
            return (
              <Link key={t.id} href={`/app/tenants/${t.id}`} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-sunken/60">
                <Avatar name={t.name} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{t.name}</p>
                  <p className="truncate text-[13px] text-graphite">
                    {room ? `${room}-${bed} · ${prop}` : "No bed"} · {t.phone.replace(/(\d{5})(\d{5})/, "$1 $2")}
                  </p>
                </div>
                <div className="hidden text-right sm:block">
                  <p className="num text-[14px]">{inr(t.rent)}</p>
                  <p className="text-[12px] text-graphite">since {fmtDate(t.moveInDate, { short: true })}</p>
                </div>
                <div className="w-[104px] text-right">
                  {t.status === "notice" ? (
                    <Chip tone="notice">Leaving</Chip>
                  ) : t.status === "onboarding" ? (
                    <Chip tone="onboarding" />
                  ) : t.status === "exited" ? (
                    <Chip tone="exited">Moved out</Chip>
                  ) : b > 0 ? (
                    <span className="num text-[14px] font-semibold text-due">{inr(b)} due</span>
                  ) : (
                    <Chip tone="paid">Paid up</Chip>
                  )}
                </div>
              </Link>
            );
          })}
        </Card>
      )}
    </>
  );
}
