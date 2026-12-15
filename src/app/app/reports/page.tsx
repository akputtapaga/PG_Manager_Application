import Link from "next/link";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { schema } from "@/db";
import { getBedMap, getProperties } from "@/lib/queries";
import { addMonths, periodEnd, periodOf, periodStart } from "@/lib/billing";
import { fmtPeriod, inr, todayIST } from "@/lib/format";
import { Card, PageHeader, SectionTitle, Stat, buttonClass } from "@/components/ui";

export const metadata = { title: "Reports" };

export default async function Reports({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { org, db } = await requireOwner();
  const sp = await searchParams;
  const today = todayIST();
  const period = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : periodOf(today);
  const start = new Date(`${periodStart(period)}T00:00:00+05:30`);
  const end = new Date(`${periodEnd(period)}T23:59:59+05:30`);

  const [pay] = await db
    .select({
      rent: sql<number>`coalesce(sum(case when ${schema.payments.kind} = 'rent' then ${schema.payments.amount} end),0)::int`,
      deposits: sql<number>`coalesce(sum(case when ${schema.payments.kind} = 'deposit' then ${schema.payments.amount} end),0)::int`,
      refunds: sql<number>`coalesce(sum(case when ${schema.payments.kind} = 'refund' then ${schema.payments.amount} end),0)::int`,
    })
    .from(schema.payments)
    .where(and(eq(schema.payments.orgId, org.id), eq(schema.payments.status, "confirmed"), gte(schema.payments.paidAt, start), lte(schema.payments.paidAt, end)));
  const [exp] = await db
    .select({ s: sql<number>`coalesce(sum(${schema.expenses.amount}),0)::int` })
    .from(schema.expenses)
    .where(and(eq(schema.expenses.orgId, org.id), gte(schema.expenses.spentOn, periodStart(period)), lte(schema.expenses.spentOn, periodEnd(period))));
  const invs = await db.select().from(schema.invoices).where(and(eq(schema.invoices.orgId, org.id), eq(schema.invoices.period, period), sql`${schema.invoices.status} <> 'void'`));
  const billed = invs.reduce((a, i) => a + i.total, 0);
  const collected = invs.reduce((a, i) => a + Math.min(i.paid, i.total), 0);
  const lateFees = invs.reduce((a, i) => a + (i.lines.find((l) => l.kind === "late_fee")?.amount ?? 0), 0);
  const elec = invs.reduce((a, i) => a + (i.lines.find((l) => l.kind === "electricity")?.amount ?? 0), 0);
  const profit = pay!.rent - exp!.s;

  const props = await getProperties(db, org.id);
  const occ = await Promise.all(
    props.map(async (p) => {
      const rooms = await getBedMap(db, org.id, p.id, period, today);
      const beds = rooms.flatMap((r) => r.beds);
      const filled = beds.filter((b) => b.state !== "vacant").length;
      const potential = rooms.reduce((a, r) => a + r.rent * r.beds.length, 0);
      return { p, beds: beds.length, filled, potential, lost: rooms.reduce((a, r) => a + r.rent * r.beds.filter((b) => b.state === "vacant").length, 0) };
    }),
  );
  const [{ living }] = await db
    .select({ living: sql<number>`count(*)::int` })
    .from(schema.tenants)
    .where(and(eq(schema.tenants.orgId, org.id), inArray(schema.tenants.status, ["active", "notice"])));

  return (
    <>
      <PageHeader
        title="Reports"
        sub={
          <span className="flex items-center gap-1">
            <Link href={`/app/reports?m=${addMonths(period, -1)}`} className="rounded-full p-1 hover:bg-sunken" aria-label="Previous month">
              <ChevronLeft className="size-4" />
            </Link>
            <span className="font-medium text-ink">{fmtPeriod(period)}</span>
            <Link href={`/app/reports?m=${addMonths(period, 1)}`} className="rounded-full p-1 hover:bg-sunken" aria-label="Next month">
              <ChevronRight className="size-4" />
            </Link>
          </span>
        }
        actions={
          <>
            <a href={`/api/export?type=payments&m=${period}`} className={buttonClass("secondary")}>
              <Download className="size-4" /> Payments
            </a>
            <a href={`/api/export?type=bills&m=${period}`} className={buttonClass("secondary")}>
              <Download className="size-4" /> Bills
            </a>
            <a href={`/api/export?type=tenants`} className={buttonClass("secondary")}>
              <Download className="size-4" /> Tenants
            </a>
          </>
        }
      />
      <Card className="mb-6 p-6">
        <p className="text-[14px] text-graphite">Profit in {fmtPeriod(period)} (rent received minus expenses)</p>
        <p className={"font-display num mt-1 text-[52px] leading-none " + (profit < 0 ? "text-overdue" : "")}>{inr(profit)}</p>
        <div className="mt-5 grid gap-4 border-t border-stone pt-5 text-[14px] sm:grid-cols-3">
          <div>
            <p className="text-graphite">Rent received</p>
            <p className="num text-[20px] font-semibold text-paid">{inr(pay!.rent)}</p>
          </div>
          <div>
            <p className="text-graphite">Expenses</p>
            <p className="num text-[20px] font-semibold">{inr(exp!.s)}</p>
          </div>
          <div>
            <p className="text-graphite">Deposits in / refunded</p>
            <p className="num text-[20px] font-semibold">
              {inr(pay!.deposits)} <span className="text-[14px] font-normal text-graphite">/ {inr(pay!.refunds)}</span>
            </p>
          </div>
        </div>
      </Card>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Collection rate" value={billed ? `${Math.round((collected / billed) * 100)}%` : "—"} sub={`${inr(collected)} of ${inr(billed)}`} />
        <Stat label="Late fees charged" value={inr(lateFees)} />
        <Stat label="Electricity recovered" value={inr(elec)} />
        <Stat label="Tenants living" value={living} />
      </div>
      <SectionTitle>Occupancy by property</SectionTitle>
      <div className="grid gap-3 md:grid-cols-2">
        {occ.map(({ p, beds, filled, potential, lost }) => (
          <Card key={p.id} className="p-5">
            <div className="flex items-start justify-between">
              <p className="text-[15px] font-medium">{p.name}</p>
              <p className="font-display num text-[30px] leading-none">{beds ? Math.round((filled / beds) * 100) : 0}%</p>
            </div>
            <p className="mt-1 text-[13.5px] text-graphite">
              {filled} of {beds} beds filled · full rent roll {inr(potential)}/month
            </p>
            {lost > 0 && <p className="mt-2 text-[13.5px] text-overdue">Vacant beds cost you {inr(lost)} this month</p>}
          </Card>
        ))}
      </div>
    </>
  );
}
