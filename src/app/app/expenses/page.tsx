import Link from "next/link";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { ChevronLeft, ChevronRight, Receipt } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { schema } from "@/db";
import { getProperties } from "@/lib/queries";
import { addMonths, periodEnd, periodOf, periodStart } from "@/lib/billing";
import { fmtDate, fmtPeriod, inr, todayIST } from "@/lib/format";
import { Card, Empty, PageHeader, SectionTitle } from "@/components/ui";
import { ActionButton } from "@/components/owner-buttons";
import { addExpense, deleteExpense } from "@/app/actions/owner";
import { ExpenseSheet } from "./form";

export const metadata = { title: "Expenses" };

export default async function Expenses({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { org, db, user } = await requireOwner();
  const sp = await searchParams;
  const period = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : periodOf(todayIST());
  const props = await getProperties(db, org.id);
  const rows = await db
    .select({ e: schema.expenses, prop: schema.properties.name })
    .from(schema.expenses)
    .leftJoin(schema.properties, eq(schema.properties.id, schema.expenses.propertyId))
    .where(and(eq(schema.expenses.orgId, org.id), gte(schema.expenses.spentOn, periodStart(period)), lte(schema.expenses.spentOn, periodEnd(period))))
    .orderBy(desc(schema.expenses.spentOn));
  const total = rows.reduce((a, r) => a + r.e.amount, 0);
  const byCat = new Map<string, number>();
  for (const r of rows) byCat.set(r.e.category, (byCat.get(r.e.category) ?? 0) + r.e.amount);
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <>
      <PageHeader
        title="Expenses"
        sub={
          <span className="flex items-center gap-1">
            <Link href={`/app/expenses?m=${addMonths(period, -1)}`} className="rounded-full p-1 hover:bg-sunken" aria-label="Previous month">
              <ChevronLeft className="size-4" />
            </Link>
            <span className="font-medium text-ink">{fmtPeriod(period)}</span>
            <Link href={`/app/expenses?m=${addMonths(period, 1)}`} className="rounded-full p-1 hover:bg-sunken" aria-label="Next month">
              <ChevronRight className="size-4" />
            </Link>
            · <span className="num">{inr(total)}</span> spent
          </span>
        }
        actions={<ExpenseSheet action={addExpense} properties={props.map((p) => ({ id: p.id, name: p.name }))} today={todayIST()} />}
      />
      {rows.length === 0 ? (
        <Empty icon={<Receipt className="size-8" />} title="No expenses this month" body="Track groceries, salaries, electricity and repairs to see your real profit." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <SectionTitle>By category</SectionTitle>
            <Card className="space-y-3.5 p-5">
              {cats.map(([c, amt]) => (
                <div key={c}>
                  <div className="mb-1 flex justify-between text-[14px]">
                    <span>{c}</span>
                    <span className="num font-medium">{inr(amt)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-sunken">
                    <div className="h-full rounded-full bg-ink/70" style={{ width: `${(amt / cats[0]![1]) * 100}%` }} />
                  </div>
                </div>
              ))}
            </Card>
          </div>
          <div>
            <SectionTitle>All entries</SectionTitle>
            <Card className="divide-y divide-stone">
              {rows.map(({ e, prop }) => (
                <div key={e.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-medium">{e.category}</p>
                    <p className="truncate text-[12.5px] text-graphite">
                      {fmtDate(e.spentOn, { short: true })} {prop && `· ${prop}`} {e.note && `· ${e.note}`}
                    </p>
                  </div>
                  <p className="num font-semibold">{inr(e.amount)}</p>
                  {user.role === "owner" && (
                    <ActionButton action={deleteExpense.bind(null, e.id)} variant="ghost" confirm="Delete this expense?">
                      Delete
                    </ActionButton>
                  )}
                </div>
              ))}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
