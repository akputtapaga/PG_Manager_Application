import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { bedLabel } from "@/lib/queries";
import { fmtDate, fmtPeriod, inr, kindLabel, methodLabel } from "@/lib/format";
import { Logo } from "@/components/brand";
import { PrintButton } from "@/components/print";

export const metadata = { title: "Receipt", robots: { index: false } };

export default async function ReceiptPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const [row] = await db
    .select({ p: schema.payments, t: schema.tenants, org: schema.orgs })
    .from(schema.payments)
    .innerJoin(schema.tenants, eq(schema.tenants.id, schema.payments.tenantId))
    .innerJoin(schema.orgs, eq(schema.orgs.id, schema.payments.orgId))
    .where(eq(schema.payments.publicToken, token));
  if (!row || row.p.status !== "confirmed") notFound();
  const { p, t, org } = row;
  const [inv] = p.invoiceId ? await db.select().from(schema.invoices).where(eq(schema.invoices.id, p.invoiceId)) : [];
  const bed = await bedLabel(db, t.bedId);
  return (
    <main className="mx-auto max-w-[560px] px-4 py-8 print:py-0">
      <div className="card p-7 print:border-0 print:shadow-none">
        <div className="flex items-start justify-between gap-4">
          <div>
            <Logo size={26} name={org.name} />
            <p className="mt-2 max-w-[260px] text-[12.5px] text-graphite">{org.address}</p>
          </div>
          <div className="shrink-0 text-right whitespace-nowrap">
            <p className="text-[12px] uppercase tracking-[0.08em] text-graphite">Receipt</p>
            <p className="font-medium">{p.receiptNo}</p>
            <p className="text-[13px] text-graphite">{fmtDate(p.paidAt)}</p>
          </div>
        </div>
        <div className="my-7 rounded-[14px] bg-paid-soft p-5 text-center">
          <p className="text-[13px] text-paid">{p.kind === "refund" ? "Refunded" : "Received with thanks"}</p>
          <p className="font-display num text-[46px] leading-tight text-paid">{inr(p.amount)}</p>
        </div>
        <dl className="space-y-2.5 text-[14px]">
          {[
            ["From", t.name],
            ["Room", bed ? `${bed.room}-${bed.bed}, ${bed.property}` : "—"],
            ["For", inv ? `${kindLabel(p.kind)} · ${fmtPeriod(inv.period)} (${inv.number})` : kindLabel(p.kind)],
            ["Paid by", methodLabel(p.method) + (p.reference ? ` · ref ${p.reference}` : "")],
            ...(inv ? [["Bill balance", inv.total - inv.paid > 0 ? inr(inv.total - inv.paid) : "Nil"]] : []),
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-6 border-b border-stone pb-2.5 last:border-0">
              <dt className="text-graphite">{k}</dt>
              <dd className="text-right">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-[12px] text-faint">This is a computer-generated receipt and does not need a signature.</p>
      </div>
      <div className="no-print mt-4 flex justify-center">
        <PrintButton />
      </div>
    </main>
  );
}
