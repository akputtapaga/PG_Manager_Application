import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ShieldCheck } from "lucide-react";
import { getDb, schema } from "@/db";
import { fmtDate, fmtPeriod, inr, todayIST } from "@/lib/format";
import { qrSvg, upiLink } from "@/lib/upi";
import { Logo } from "@/components/brand";
import { Card, Chip } from "@/components/ui";
import { ToastProvider } from "@/components/client";
import { reportUpiPayment } from "@/app/actions/tenant";
import { PayActions } from "./client";

export const metadata = { title: "Pay rent", robots: { index: false } };

export default async function Pay({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const [row] = await db
    .select({ inv: schema.invoices, t: schema.tenants, org: schema.orgs })
    .from(schema.invoices)
    .innerJoin(schema.tenants, eq(schema.tenants.id, schema.invoices.tenantId))
    .innerJoin(schema.orgs, eq(schema.orgs.id, schema.invoices.orgId))
    .where(eq(schema.invoices.publicToken, token));
  if (!row) notFound();
  const { inv, t, org } = row;
  const balance = inv.total - inv.paid;
  const today = todayIST();
  const overdue = inv.status !== "paid" && inv.dueDate < today;
  const [verifying] = await db.select().from(schema.payments).where(and(eq(schema.payments.invoiceId, inv.id), eq(schema.payments.status, "verifying")));
  const upi = org.upiId ? upiLink({ upiId: org.upiId, name: org.upiName || org.name, amount: balance, note: `${inv.number} ${t.name.split(" ")[0]}`, ref: inv.number }) : null;
  const qr = upi ? await qrSvg(upi) : null;

  return (
    <ToastProvider>
      <main className="mx-auto min-h-dvh max-w-[460px] px-4 py-6">
        <Logo size={26} name={org.name} />
        <Card className="mt-6 overflow-hidden">
          <div className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-[14px] text-graphite">
                {fmtPeriod(inv.period)} · {t.name}
              </p>
              <Chip tone={inv.status === "paid" ? "paid" : overdue ? "overdue" : "due"}>{inv.status === "paid" ? "Paid" : overdue ? "Overdue" : "Due"}</Chip>
            </div>
            <p className={"font-display num mt-1 text-[52px] leading-none " + (inv.status === "paid" ? "text-paid" : "")} data-testid="pay-amount">
              {inv.status === "paid" ? inr(inv.total) : inr(balance)}
            </p>
            <p className="mt-1 text-[13.5px] text-graphite">
              {inv.status === "paid" ? "Paid in full. Thank you!" : `Due ${fmtDate(inv.dueDate)}`} · {inv.number}
            </p>
          </div>
          <div className="space-y-1.5 border-t border-stone bg-sunken/60 px-5 py-4 text-[14px]">
            {inv.lines
              .filter((l) => l.amount > 0)
              .map((l, i) => (
                <div key={i} className="flex justify-between gap-4">
                  <span className="text-graphite">{l.label}</span>
                  <span className="num">{inr(l.amount)}</span>
                </div>
              ))}
            {inv.paid > 0 && inv.status !== "paid" && (
              <div className="flex justify-between gap-4 text-paid">
                <span>Already paid</span>
                <span className="num">-{inr(inv.paid)}</span>
              </div>
            )}
          </div>
        </Card>

        {inv.status !== "paid" && (
          <>
            {verifying ? (
              <div className="pop mt-5 rounded-[14px] bg-accent-soft p-4 text-[14.5px] text-accent">
                {`We got your payment of ${inr(verifying.amount)} (ref ${verifying.reference}). The owner will confirm it shortly.`}
              </div>
            ) : (
              <PayActions
                upi={upi}
                qr={qr}
                balance={balance}
                report={reportUpiPayment.bind(null, token)}
              />
            )}
          </>
        )}
        <p className="mt-8 flex items-center justify-center gap-1.5 text-[12.5px] text-faint">
          <ShieldCheck className="size-3.5" /> Money goes straight to {org.upiName || org.name}
        </p>
      </main>
    </ToastProvider>
  );
}
