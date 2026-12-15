import { and, desc, eq, gte, isNull, or } from "drizzle-orm";
import { ArrowRight, Bell, FileText, Home, Receipt } from "lucide-react";
import { requireTenant } from "@/lib/auth";
import { schema } from "@/db";
import { bedLabel } from "@/lib/queries";
import { addDays } from "@/lib/billing";
import { fmtDate, fmtPeriod, inr, methodLabel, timeAgo, todayIST } from "@/lib/format";
import { Logo } from "@/components/brand";
import { Card, Chip, LinkButton, SectionTitle, buttonClass, cx } from "@/components/ui";
import { ToastProvider } from "@/components/client";
import { tenantLogout } from "@/app/actions/auth";
import { changeOwnPin, raiseComplaint, tenantGiveNotice, toggleMeal } from "@/app/actions/tenant";
import { ComplaintSheet, MealToggles, NoticeSheet, PinSheet } from "./client";

export const metadata = { title: "My PG" };

export default async function TenantHome({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { tenant: t, org, db } = await requireTenant();
  const today = todayIST();
  const tomorrow = addDays(today, 1);
  const dayIdx = (d: string) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;
  const [bed, invs, pays, complaints, notices, menu, skips] = await Promise.all([
    bedLabel(db, t.bedId),
    db.select().from(schema.invoices).where(eq(schema.invoices.tenantId, t.id)).orderBy(desc(schema.invoices.period)).limit(6),
    db.select().from(schema.payments).where(and(eq(schema.payments.tenantId, t.id), eq(schema.payments.status, "confirmed"))).orderBy(desc(schema.payments.paidAt)).limit(6),
    db.select().from(schema.complaints).where(eq(schema.complaints.tenantId, t.id)).orderBy(desc(schema.complaints.createdAt)).limit(5),
    db
      .select()
      .from(schema.announcements)
      .where(and(eq(schema.announcements.orgId, t.orgId), t.propertyId ? or(isNull(schema.announcements.propertyId), eq(schema.announcements.propertyId, t.propertyId)) : isNull(schema.announcements.propertyId)))
      .orderBy(desc(schema.announcements.createdAt))
      .limit(3),
    t.propertyId ? db.select().from(schema.menus).where(eq(schema.menus.propertyId, t.propertyId)) : Promise.resolve([]),
    db.select().from(schema.mealOptOuts).where(and(eq(schema.mealOptOuts.tenantId, t.id), gte(schema.mealOptOuts.onDate, today))),
  ]);
  const open = invs.filter((i) => i.status === "unpaid" || i.status === "partial").sort((a, b) => a.period.localeCompare(b.period));
  const due = open.reduce((a, i) => a + i.total - i.paid, 0);
  const overdue = open.some((i) => i.dueDate < today);
  const welcome = (await searchParams).welcome;
  const verifying = await db
    .select()
    .from(schema.payments)
    .where(and(eq(schema.payments.tenantId, t.id), eq(schema.payments.status, "verifying")));
  const menuFor = (d: string) => menu.find((m) => m.day === dayIdx(d));

  return (
    <ToastProvider>
      <main className="mx-auto max-w-[480px] px-4 pt-5 pb-16">
        <header className="mb-6 flex items-center justify-between">
          <Logo size={26} name={org.name} />
          <form action={tenantLogout}>
            <button className="text-[13px] text-graphite">Sign out</button>
          </form>
        </header>

        {welcome && t.status === "onboarding" && (
          <div className="pop mb-5 rounded-[14px] bg-paid-soft p-4 text-[14.5px] text-paid">
            Check-in done! {org.name} will verify your documents. Your bed is reserved.
          </div>
        )}

        <p className="text-[14px] text-graphite">Hi {t.name.split(" ")[0]}</p>
        <h1 className="font-display text-[32px] leading-tight">{bed ? `Room ${bed.room} · Bed ${bed.bed}` : org.name}</h1>
        {t.status === "notice" && t.moveOutDate && <p className="mt-1 text-[14px] text-notice">Your last day: {fmtDate(t.moveOutDate)}</p>}

        {/* Rent card */}
        <Card className={cx("mt-5 p-5", overdue && "border-overdue/40")}>
          {due > 0 ? (
            <>
              <div className="flex items-center justify-between">
                <p className="text-[14px] text-graphite">{overdue ? "Overdue" : `Due by ${fmtDate(open[0]!.dueDate, { short: true })}`}</p>
                <Chip tone={overdue ? "overdue" : "due"}>{fmtPeriod(open[0]!.period, { short: true })}</Chip>
              </div>
              <p className={cx("font-display num mt-1 text-[48px] leading-none", overdue && "text-overdue")} data-testid="tenant-due">
                {inr(due)}
              </p>
              {verifying.length > 0 ? (
                <p className="mt-4 rounded-[12px] bg-accent-soft px-3 py-2.5 text-[14px] text-accent">Payment of {inr(verifying[0]!.amount)} sent · waiting for the owner to confirm</p>
              ) : (
                <LinkButton href={`/pay/${open[0]!.publicToken}`} variant="primary" size="lg" className="mt-5 w-full">
                  Pay with UPI <ArrowRight className="size-4" />
                </LinkButton>
              )}
            </>
          ) : (
            <div className="flex items-center gap-4">
              <span className="pop grid size-12 place-items-center rounded-full bg-paid-soft text-paid">
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="m5 12 5 5 9-10" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <div>
                <p className="font-display text-[26px] leading-tight">All paid up</p>
                <p className="text-[14px] text-graphite">Rent {inr(t.rent)}/month · next bill on the 1st</p>
              </div>
            </div>
          )}
        </Card>

        {/* Food */}
        {t.foodOpted && menu.length > 0 && t.status !== "onboarding" && (
          <section className="mt-8">
            <SectionTitle>Food · tap to skip a meal</SectionTitle>
            <Card className="divide-y divide-stone">
              {[today, tomorrow].map((d) => (
                <MealToggles
                  key={d}
                  date={d}
                  label={d === today ? "Today" : "Tomorrow"}
                  menu={menuFor(d) ? { breakfast: menuFor(d)!.breakfast, lunch: menuFor(d)!.lunch, dinner: menuFor(d)!.dinner } : null}
                  skipped={skips.filter((s) => s.onDate === d).map((s) => s.meal)}
                  action={toggleMeal}
                />
              ))}
            </Card>
          </section>
        )}

        {/* Notices */}
        {notices.length > 0 && (
          <section className="mt-8">
            <SectionTitle>Notices</SectionTitle>
            <div className="space-y-2">
              {notices.map((n) => (
                <Card key={n.id} className="flex gap-3 p-4">
                  <Bell className="mt-0.5 size-4 shrink-0 text-graphite" />
                  <div>
                    <p className="text-[14.5px] font-medium">{n.title}</p>
                    <p className="text-[14px] text-graphite">{n.body}</p>
                    <p className="mt-1 text-[12px] text-faint">{timeAgo(n.createdAt)}</p>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* Complaints */}
        <section className="mt-8">
          <SectionTitle action={<ComplaintSheet action={raiseComplaint} />}>Complaints</SectionTitle>
          <Card className="divide-y divide-stone">
            {complaints.length === 0 && <p className="p-4 text-[14px] text-graphite">Something broken? Raise it here with a photo.</p>}
            {complaints.map((c) => (
              <div key={c.id} className="flex items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-medium">{c.category}</p>
                  <p className="truncate text-[13px] text-graphite">{c.description}</p>
                </div>
                <Chip tone={c.status} />
              </div>
            ))}
          </Card>
        </section>

        {/* Receipts */}
        <section className="mt-8">
          <SectionTitle>Receipts</SectionTitle>
          <Card className="divide-y divide-stone">
            {pays.length === 0 && <p className="p-4 text-[14px] text-graphite">Receipts appear here after you pay.</p>}
            {pays.map((p) => (
              <a key={p.id} href={`/receipt/${p.publicToken}`} className="flex items-center gap-3 p-4 hover:bg-sunken/50">
                <Receipt className="size-4 text-graphite" />
                <div className="flex-1">
                  <p className="text-[14.5px] font-medium">{p.receiptNo}</p>
                  <p className="text-[12.5px] text-graphite">
                    {fmtDate(p.paidAt)} · {methodLabel(p.method)}
                  </p>
                </div>
                <p className="num font-semibold">{inr(p.amount)}</p>
              </a>
            ))}
          </Card>
        </section>

        {/* My stay */}
        <section className="mt-8">
          <SectionTitle>My stay</SectionTitle>
          <Card className="space-y-3 p-5 text-[14px]">
            <div className="flex justify-between">
              <span className="text-graphite">Rent</span>
              <span className="num">{inr(t.rent)}/month</span>
            </div>
            <div className="flex justify-between">
              <span className="text-graphite">Deposit paid</span>
              <span className="num">{inr(t.depositPaid)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-graphite">Since</span>
              <span>{fmtDate(t.moveInDate)}</span>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-stone pt-4">
              <a href={`/agreement/${t.id}`} className={buttonClass("secondary", "sm")}>
                <FileText className="size-4" /> Agreement
              </a>
              {t.status === "active" && <NoticeSheet action={tenantGiveNotice} min={tomorrow} suggested={addDays(today, org.noticePeriodDays)} days={org.noticePeriodDays} />}
              <PinSheet action={changeOwnPin} />
            </div>
          </Card>
        </section>

        {org.houseRules && (
          <section className="mt-8">
            <SectionTitle>House rules</SectionTitle>
            <Card className="flex gap-3 p-4 text-[14px] text-graphite">
              <Home className="mt-0.5 size-4 shrink-0" />
              <p>{org.houseRules}</p>
            </Card>
          </section>
        )}
        <p className="mt-10 text-center text-[12.5px] text-faint">
          {org.name} · {org.phone && <a href={`tel:+91${org.phone}`}>{org.phone}</a>}
        </p>
      </main>
    </ToastProvider>
  );
}

