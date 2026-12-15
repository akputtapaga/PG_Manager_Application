import Link from "next/link";
import { ArrowUpRight, BedDouble, CircleAlert, DoorOpen, Inbox, LogIn, ShieldCheck, Wrench } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { getDashboard } from "@/lib/queries";
import { generateInvoices, refreshLateFees } from "@/lib/rent";
import { fmtDate, fmtPeriod, inr, kindLabel, methodLabel, monthName, timeAgo, todayIST } from "@/lib/format";
import { periodOf, daysBetween } from "@/lib/billing";
import { Avatar, Card, Chip, LinkButton, Progress, SectionTitle } from "@/components/ui";
import { CountUp, WhatsAppButton } from "@/components/client";
import { ActionButton } from "@/components/owner-buttons";
import { IncomeChart } from "@/components/charts";
import { approveCheckIn, confirmPaymentAction, rejectPaymentAction, sendReminder } from "@/app/actions/owner";

export const metadata = { title: "Home" };

export default async function Dashboard() {
  const { org, user, db } = await requireOwner();
  const today = todayIST();
  const period = periodOf(today);
  // Bills for the month are created automatically (cron does it too; this is idempotent).
  await generateInvoices(db, org, period);
  await refreshLateFees(db, org, today);
  const d = await getDashboard(db, org.id, period, today);
  const pct = d.billed ? Math.round((d.collected / d.billed) * 100) : 0;
  const occ = d.totalBeds ? Math.round((d.occupied / d.totalBeds) * 100) : 0;
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const attention = d.verifying.length + d.overdue.length + d.onboarding.length + d.openComplaints;

  return (
    <div className="space-y-6">
      <div className="rise flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[14px] text-graphite">
            {greet}, {user.name.split(" ")[0]}
          </p>
          <h1 className="font-display mt-1 text-[34px] leading-[1.05] md:text-[42px]">{fmtPeriod(period)}</h1>
        </div>
        <div className="flex gap-2">
          <LinkButton href="/app/tenants/new" variant="primary">
            Add tenant
          </LinkButton>
          <LinkButton href="/app/rent">Rent</LinkButton>
        </div>
      </div>

      {/* Hero: money collected this month */}
      <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <Card className="rise relative overflow-hidden p-6 md:p-7">
          <div className="flex items-start justify-between gap-4">
            <p className="text-[14px] text-graphite">Rent collected in {monthName(period)}</p>
            <Chip tone={pct >= 90 ? "paid" : "due"}>{pct}% collected</Chip>
          </div>
          <p className="font-display num mt-2 text-[52px] leading-none tracking-[-0.045em] md:text-[64px]" data-testid="collected">
            <CountUp value={d.collected} />
          </p>
          <p className="mt-2 text-[14.5px] text-graphite">
            of <span className="num text-ink">{inr(d.billed)}</span> billed · <span className="num text-ink">{inr(d.pending)}</span> still to come
          </p>
          <Progress value={pct} className="mt-5 h-2.5" />
          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-stone pt-5 text-[13px]">
            <div>
              <p className="text-graphite">Paid</p>
              <p className="num mt-0.5 text-[20px] font-semibold">
                {d.paidCount}
                <span className="text-[14px] font-normal text-faint">/{d.invoicesCount}</span>
              </p>
            </div>
            <div>
              <p className="text-graphite">Overdue</p>
              <p className="num mt-0.5 text-[20px] font-semibold text-overdue">{inr(d.overdueTotal)}</p>
            </div>
            <div>
              <p className="text-graphite">Deposits held</p>
              <p className="num mt-0.5 text-[20px] font-semibold">{inr(d.depositsHeld)}</p>
            </div>
          </div>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <Link href="/app/beds" className="card rise group block p-5 transition hover:shadow-float">
            <div className="flex items-center justify-between">
              <p className="text-[14px] text-graphite">Occupancy</p>
              <ArrowUpRight className="size-4 text-faint transition group-hover:text-ink" />
            </div>
            <div className="mt-2 flex items-end gap-3">
              <p className="font-display num text-[44px] leading-none">{occ}%</p>
              <p className="pb-1 text-[13.5px] text-graphite">
                {d.occupied} of {d.totalBeds} beds
              </p>
            </div>
            <div className="mt-4 flex h-2 gap-[3px]">
              {Array.from({ length: Math.min(d.totalBeds, 48) }, (_, i) => (
                <span key={i} className={"flex-1 rounded-full " + (i < Math.round((d.occupied / Math.max(1, d.totalBeds)) * Math.min(d.totalBeds, 48)) ? "bg-ink" : "bg-stone")} />
              ))}
            </div>
            <p className="mt-3 text-[13px] text-graphite">
              <span className="font-medium text-ink">{d.vacant} vacant</span>
              {d.leaving.length > 0 && ` · ${d.leaving.length} leaving soon`}
            </p>
          </Link>
          <Card className="rise p-5">
            <p className="text-[14px] text-graphite">This month vs expenses</p>
            <p className="num mt-2 text-[26px] font-semibold tracking-tight">
              {inr((d.series.at(-1)?.income ?? 0) - (d.series.at(-1)?.expenses ?? 0), { sign: true })}
            </p>
            <p className="text-[13px] text-graphite">
              {inr(d.series.at(-1)?.income ?? 0)} in · {inr(d.series.at(-1)?.expenses ?? 0)} out so far
            </p>
          </Card>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        {/* Needs attention */}
        <section className="min-w-0">
          <SectionTitle action={<span className="num text-[13px] text-faint">{attention} items</span>}>Needs your attention</SectionTitle>
          <Card className="divide-y divide-stone">
            {d.verifying.map(({ p, t }) => (
              <div key={p.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="grid size-9 place-items-center rounded-full bg-accent-soft text-accent">
                  <ShieldCheck className="size-[18px]" />
                </span>
                <div className="min-w-[200px] flex-1">
                  <p className="text-[14.5px] font-medium">
                    {t.name} says they paid <span className="num">{inr(p.amount)}</span>
                  </p>
                  <p className="text-[13px] text-graphite">UPI ref {p.reference ?? "—"} · check your bank app</p>
                </div>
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
            {d.onboarding.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="grid size-9 place-items-center rounded-full bg-accent-soft text-accent">
                  <LogIn className="size-[18px]" />
                </span>
                <div className="min-w-[200px] flex-1">
                  <p className="text-[14.5px] font-medium">{t.name} finished online check-in</p>
                  <p className="text-[13px] text-graphite">KYC and signed agreement received · moves in {fmtDate(t.moveInDate, { short: true })}</p>
                </div>
                <div className="ml-auto flex gap-2">
                  <LinkButton href={`/app/tenants/${t.id}`} size="sm" variant="ghost">
                    Review
                  </LinkButton>
                  <ActionButton action={approveCheckIn.bind(null, t.id)} variant="primary">
                    Approve
                  </ActionButton>
                </div>
              </div>
            ))}
            {d.overdue.slice(0, 6).map((o) => (
              <div key={o.invoiceId} className="flex items-center gap-3 p-4">
                <Avatar name={o.name} />
                <div className="min-w-0 flex-1">
                  <Link href={`/app/tenants/${o.tenantId}`} className="text-[14.5px] font-medium hover:underline">
                    {o.name}
                  </Link>
                  <p className="text-[13px] text-graphite">
                    <span className="num font-medium text-overdue">{inr(o.balance)}</span> · {o.daysLate} days late · {fmtPeriod(o.period, { short: true })}
                  </p>
                </div>
                <WhatsAppButton action={sendReminder.bind(null, o.invoiceId)} label="Remind" />
              </div>
            ))}
            {d.overdue.length > 6 && (
              <Link href="/app/rent?f=overdue" className="block p-4 text-center text-[14px] font-medium text-graphite hover:text-ink">
                See all {d.overdue.length} overdue
              </Link>
            )}
            {d.leaving.slice(0, 3).map((t) => (
              <div key={t.id} className="flex items-center gap-3 p-4">
                <span className="grid size-9 place-items-center rounded-full bg-sunken text-notice">
                  <DoorOpen className="size-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-medium">{t.name} is moving out</p>
                  <p className="text-[13px] text-graphite">
                    {fmtDate(t.moveOutDate)} · in {Math.max(0, daysBetween(today, t.moveOutDate!))} days · bed opens for new tenants
                  </p>
                </div>
                <LinkButton href={`/app/tenants/${t.id}`} size="sm">
                  Settle
                </LinkButton>
              </div>
            ))}
            {d.openComplaints > 0 && (
              <Link href="/app/complaints" className="flex items-center gap-3 p-4 hover:bg-sunken/50">
                <span className="grid size-9 place-items-center rounded-full bg-due-soft text-due">
                  <Wrench className="size-[18px]" />
                </span>
                <p className="flex-1 text-[14.5px] font-medium">{d.openComplaints} complaints open</p>
                <ArrowUpRight className="size-4 text-faint" />
              </Link>
            )}
            {d.newLeads > 0 && (
              <Link href="/app/leads" className="flex items-center gap-3 p-4 hover:bg-sunken/50">
                <span className="grid size-9 place-items-center rounded-full bg-accent-soft text-accent">
                  <Inbox className="size-[18px]" />
                </span>
                <p className="flex-1 text-[14.5px] font-medium">{d.newLeads} new enquiries for vacant beds</p>
                <ArrowUpRight className="size-4 text-faint" />
              </Link>
            )}
            {attention === 0 && d.leaving.length === 0 && d.newLeads === 0 && (
              <div className="flex flex-col items-center p-10 text-center">
                <CircleAlert className="mb-2 size-6 text-paid" />
                <p className="font-display text-xl">All clear</p>
                <p className="text-[14px] text-graphite">Nothing needs you right now.</p>
              </div>
            )}
          </Card>
        </section>

        <section className="min-w-0 space-y-6">
          <div>
            <SectionTitle>Last 6 months</SectionTitle>
            <Card className="p-4 pt-5">
              <IncomeChart data={d.series} />
              <div className="mt-2 flex gap-4 px-2 text-[12.5px] text-graphite">
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm bg-paid" /> Rent collected
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm bg-stone-strong" /> Expenses
                </span>
              </div>
            </Card>
          </div>
          <div>
            <SectionTitle action={<Link href="/app/rent" className="text-[13px] text-graphite hover:text-ink">All</Link>}>Latest payments</SectionTitle>
            <Card className="divide-y divide-stone">
              {d.recent.map(({ p, t }) => (
                <div key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar name={t.name} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium">{t.name}</p>
                    <p className="text-[12.5px] text-graphite">
                      {kindLabel(p.kind)} · {methodLabel(p.method)} · {timeAgo(p.paidAt)}
                    </p>
                  </div>
                  <p className="num text-[14.5px] font-semibold text-paid">+{inr(p.amount)}</p>
                </div>
              ))}
              {!d.recent.length && (
                <div className="p-8 text-center text-[14px] text-graphite">
                  <BedDouble className="mx-auto mb-2 size-6 text-faint" />
                  Payments will show up here.
                </div>
              )}
            </Card>
          </div>
        </section>
      </div>
    </div>
  );
}
