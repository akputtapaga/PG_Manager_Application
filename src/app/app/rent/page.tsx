import Link from "next/link";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { ChevronLeft, ChevronRight, ExternalLink, ReceiptIndianRupee } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { schema } from "@/db";
import { generateInvoices, refreshLateFees } from "@/lib/rent";
import { addMonths, periodOf } from "@/lib/billing";
import { fmtDate, fmtPeriod, inr, methodLabel, todayIST } from "@/lib/format";
import { Avatar, Card, Chip, Empty, PageHeader, Stat, Table, buttonClass, cx } from "@/components/ui";
import { WhatsAppButton } from "@/components/client";
import { ActionButton } from "@/components/owner-buttons";
import { ChargeSheetButton, PaymentSheetButton } from "@/components/forms";
import {
  addCharge,
  confirmPaymentAction,
  generateMonth,
  recordPaymentAction,
  rejectPaymentAction,
  sendReminder,
  waiveLateFee,
} from "@/app/actions/owner";

export const metadata = { title: "Rent" };

const filters = [
  ["all", "All"],
  ["pending", "Pending"],
  ["overdue", "Overdue"],
  ["paid", "Paid"],
] as const;

export default async function Rent({ searchParams }: { searchParams: Promise<{ m?: string; f?: string }> }) {
  const { org, db } = await requireOwner();
  const sp = await searchParams;
  const today = todayIST();
  const current = periodOf(today);
  const period = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : current;
  const f = filters.some(([k]) => k === sp.f) ? sp.f! : "all";
  if (period === current) await generateInvoices(db, org, period);
  await refreshLateFees(db, org, today);

  const rows = await db
    .select({ inv: schema.invoices, t: schema.tenants, room: schema.rooms.name, bed: schema.beds.label })
    .from(schema.invoices)
    .innerJoin(schema.tenants, eq(schema.tenants.id, schema.invoices.tenantId))
    .leftJoin(schema.beds, eq(schema.beds.id, schema.tenants.bedId))
    .leftJoin(schema.rooms, eq(schema.rooms.id, schema.beds.roomId))
    .where(and(eq(schema.invoices.orgId, org.id), f === "overdue" ? inArray(schema.invoices.status, ["unpaid", "partial"]) : eq(schema.invoices.period, period)))
    .orderBy(asc(schema.tenants.name));
  const verifying = await db
    .select({ p: schema.payments, t: schema.tenants })
    .from(schema.payments)
    .innerJoin(schema.tenants, eq(schema.tenants.id, schema.payments.tenantId))
    .where(and(eq(schema.payments.orgId, org.id), eq(schema.payments.status, "verifying")));

  const monthRows = rows.filter((r) => r.inv.period === period && r.inv.status !== "void");
  const billed = monthRows.reduce((a, r) => a + r.inv.total, 0);
  const collected = monthRows.reduce((a, r) => a + Math.min(r.inv.paid, r.inv.total), 0);
  const isOverdue = (r: (typeof rows)[number]) => r.inv.status !== "paid" && r.inv.dueDate < today;
  const shown = rows.filter((r) => {
    if (f === "pending") return r.inv.status === "unpaid" || r.inv.status === "partial";
    if (f === "overdue") return isOverdue(r);
    if (f === "paid") return r.inv.status === "paid";
    return true;
  });
  const [{ n: overdueCount }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.invoices)
    .where(and(eq(schema.invoices.orgId, org.id), inArray(schema.invoices.status, ["unpaid", "partial"]), sql`${schema.invoices.dueDate} < ${today}`));

  return (
    <>
      <PageHeader
        title="Rent"
        sub={
          <span className="flex items-center gap-1">
            <Link href={`/app/rent?m=${addMonths(period, -1)}`} className="rounded-full p-1 hover:bg-sunken" aria-label="Previous month">
              <ChevronLeft className="size-4" />
            </Link>
            <span className="min-w-[120px] text-center font-medium text-ink">{fmtPeriod(period)}</span>
            <Link href={`/app/rent?m=${addMonths(period, 1)}`} className="rounded-full p-1 hover:bg-sunken" aria-label="Next month">
              <ChevronRight className="size-4" />
            </Link>
          </span>
        }
        actions={
          <>
            <ActionButton action={generateMonth.bind(null, period)} size="md" variant={monthRows.length ? "secondary" : "primary"}>
              {monthRows.length ? "Bill new tenants" : `Create ${fmtPeriod(period, { short: true })} bills`}
            </ActionButton>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Billed" value={inr(billed)} sub={`${monthRows.length} bills`} />
        <Stat label="Collected" value={inr(collected)} tone="paid" sub={billed ? `${Math.round((collected / billed) * 100)}%` : "—"} />
        <Stat label="Pending" value={inr(billed - collected)} tone="due" sub={`${monthRows.filter((r) => r.inv.status !== "paid").length} tenants`} />
        <Stat label="Overdue (all months)" value={overdueCount} tone="overdue" sub={`as of ${fmtDate(today, { short: true })}`} />
      </div>

      {verifying.length > 0 && (
        <Card className="mb-6 border-accent/30 p-4">
          <p className="mb-3 text-[14.5px] font-medium">UPI payments to confirm · check your bank app for these references</p>
          <div className="divide-y divide-stone">
            {verifying.map(({ p, t }) => (
              <div key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                <Avatar name={t.name} size={32} />
                <p className="min-w-[180px] flex-1 text-[14px]">
                  <span className="font-medium">{t.name}</span> · <span className="num">{inr(p.amount)}</span> ·{" "}
                  <span className="text-graphite">ref {p.reference}</span>
                </p>
                <div className="ml-auto flex gap-2">
                  <ActionButton action={rejectPaymentAction.bind(null, p.id)} variant="ghost">
                    Not received
                  </ActionButton>
                  <ActionButton action={confirmPaymentAction.bind(null, p.id)} variant="success">
                    Confirm
                  </ActionButton>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="mb-4 flex w-fit gap-1 rounded-full bg-sunken p-1">
        {filters.map(([k, label]) => (
          <Link
            key={k}
            href={`/app/rent?m=${period}&f=${k}`}
            className={cx("rounded-full px-3.5 py-1.5 text-[13.5px]", f === k ? "bg-paper font-medium shadow-subtle" : "text-graphite hover:text-ink")}
          >
            {label}
            {k === "overdue" && overdueCount > 0 && <span className="num ml-1.5 text-overdue">{overdueCount}</span>}
          </Link>
        ))}
      </div>

      {shown.length === 0 ? (
        <Empty
          icon={<ReceiptIndianRupee className="size-8" />}
          title={monthRows.length ? "Nothing here" : "No bills for this month yet"}
          body={monthRows.length ? "Try another filter." : "Bills are created automatically on the 1st. You can also create them now."}
        />
      ) : (
        <>
        <div className="space-y-2.5 xl:hidden">
          {shown.map(({ inv, t, room, bed }) => {
            const balance = inv.total - inv.paid;
            const overdue = isOverdue({ inv, t, room, bed });
            const late = inv.lines.find((l) => l.kind === "late_fee" && l.amount > 0);
            return (
              <Card key={inv.id} className="p-4">
                <div className="flex items-center gap-3">
                  <Avatar name={t.name} size={36} />
                  <Link href={`/app/tenants/${t.id}`} className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium">{t.name}</p>
                    <p className="text-[12.5px] text-graphite">
                      {room ? `Room ${room}-${bed}` : "No bed"} · due {fmtDate(inv.dueDate, { short: true })}
                    </p>
                  </Link>
                  <div className="text-right">
                    <p className="num font-semibold">{inr(inv.status === "paid" ? inv.total : balance)}</p>
                    <Chip tone={inv.status === "paid" ? "paid" : overdue ? "overdue" : inv.status === "partial" ? "partial" : "due"}>
                      {inv.status === "paid" ? "Paid" : overdue ? "Overdue" : inv.status === "partial" ? "Part paid" : "Due"}
                    </Chip>
                  </div>
                </div>
                {inv.status !== "paid" && (
                  <div className="mt-3 flex gap-2 border-t border-stone pt-3">
                    <WhatsAppButton action={sendReminder.bind(null, inv.id)} label="Remind" className="flex-1" />
                    <PaymentSheetButton action={recordPaymentAction} tenantId={t.id} invoiceId={inv.id} balance={balance} name={t.name} label="Mark paid" />
                    <ChargeSheetButton action={addCharge} invoiceId={inv.id} />
                  </div>
                )}
                {inv.status !== "paid" && late && (
                  <div className="mt-2 flex items-center justify-between text-[12.5px] text-graphite">
                    <span>Includes late fee {inr(late.amount)}</span>
                    <ActionButton action={waiveLateFee.bind(null, inv.id)} variant="ghost" confirm={`Waive the ₹${late.amount} late fee?`}>
                      Waive fee
                    </ActionButton>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
        <div className="hidden xl:block">
        <Table>
          <thead>
            <tr>
              <th>Tenant</th>
              <th className="hidden 2xl:table-cell">Bill</th>
              <th className="text-right">Amount</th>
              <th>Due</th>
              <th>Status</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ inv, t, room, bed }) => {
              const balance = inv.total - inv.paid;
              const overdue = isOverdue({ inv, t, room, bed });
              const late = inv.lines.find((l) => l.kind === "late_fee" && l.amount > 0);
              return (
                <tr key={inv.id}>
                  <td>
                    <Link href={`/app/tenants/${t.id}`} className="flex items-center gap-3">
                      <Avatar name={t.name} size={32} />
                      <span>
                        <span className="block whitespace-nowrap font-medium">{t.name}</span>
                        <span className="whitespace-nowrap text-[12.5px] text-graphite">{room ? `Room ${room}-${bed}` : "No bed"}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="hidden 2xl:table-cell">
                    <span className="block whitespace-nowrap text-[13px]">{inv.number}</span>
                    <span className="text-[12px] text-graphite">
                      {inv.lines
                        .filter((l) => l.amount > 0)
                        .map((l) => (l.kind === "rent" ? "Rent" : l.kind === "late_fee" ? "Late fee" : l.kind === "electricity" ? "Power" : l.label))
                        .join(" + ")}
                    </span>
                  </td>
                  <td className="text-right">
                    <span className="num block font-semibold">{inr(inv.total)}</span>
                    {inv.paid > 0 && inv.paid < inv.total && <span className="num text-[12px] text-graphite">{inr(balance)} left</span>}
                  </td>
                  <td className={cx("whitespace-nowrap text-[13.5px]", overdue && "text-overdue")}>{fmtDate(inv.dueDate, { short: true })}</td>
                  <td>
                    <Chip tone={inv.status === "paid" ? "paid" : overdue ? "overdue" : inv.status === "partial" ? "partial" : "due"}>
                      {inv.status === "paid" ? "Paid" : overdue ? "Overdue" : inv.status === "partial" ? "Part paid" : "Due"}
                    </Chip>
                  </td>
                  <td>
                    <div className="flex justify-end gap-1.5 whitespace-nowrap">
                      {inv.status !== "paid" && (
                        <>
                          <WhatsAppButton action={sendReminder.bind(null, inv.id)} label="Remind" />
                          <PaymentSheetButton action={recordPaymentAction} tenantId={t.id} invoiceId={inv.id} balance={balance} name={t.name} label="Paid" />
                          <ChargeSheetButton action={addCharge} invoiceId={inv.id} />
                          {late && (
                            <ActionButton action={waiveLateFee.bind(null, inv.id)} variant="ghost" confirm={`Waive the ₹${late.amount} late fee?`}>
                              Waive fee
                            </ActionButton>
                          )}
                        </>
                      )}
                      <a href={`/pay/${inv.publicToken}`} target="_blank" className={buttonClass("ghost", "sm")} aria-label="Open bill">
                        <ExternalLink className="size-4" />
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        </div>
        </>
      )}
      <p className="mt-4 text-[12.5px] text-faint">
        Late fee: ₹{org.lateFeePerDay}/day after {org.lateFeeGraceDays} grace days, up to ₹{org.lateFeeCap}. Change it in Settings. Payments by{" "}
        {["UPI", "cash", "bank"].map(methodLabel).join(", ")}.
      </p>
    </>
  );
}
