import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getOwnerSession, getTenantSessionSoft } from "@/lib/auth";
import { agreementSections } from "@/lib/agreement";
import { bedLabel } from "@/lib/queries";
import { fmtDate } from "@/lib/format";
import { PrintButton } from "@/components/print";

export const metadata = { title: "Rental agreement", robots: { index: false } };

export default async function Agreement({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await getOwnerSession();
  const tenantS = await getTenantSessionSoft();
  if (!owner && !tenantS) redirect("/login");
  const db = await getDb();
  const [t] = await db.select().from(schema.tenants).where(eq(schema.tenants.id, id));
  if (!t) notFound();
  if (!(owner?.orgId === t.orgId || tenantS?.tid === t.id)) notFound();
  const [org] = await db.select().from(schema.orgs).where(eq(schema.orgs.id, t.orgId));
  const [ownerUser] = await db.select().from(schema.users).where(eq(schema.users.orgId, t.orgId)).limit(1);
  const bed = await bedLabel(db, t.bedId);
  const sections = agreementSections({
    pg: org!.name,
    ownerName: ownerUser?.name ?? org!.name,
    address: bed ? `${bed.property}, ${org!.address ?? ""}` : org!.address ?? "",
    tenant: t.name,
    phone: t.phone,
    room: bed ? `Room ${bed.room}, bed ${bed.bed} (${bed.sharing}-sharing${bed.ac ? ", AC" : ""})` : "the PG",
    rent: t.rent,
    deposit: t.deposit,
    moveIn: t.moveInDate,
    dueDay: org!.rentDueDay,
    lateFeePerDay: org!.lateFeePerDay,
    graceDays: org!.lateFeeGraceDays,
    noticeDays: org!.noticePeriodDays,
    electricityRate: org!.electricityRate,
    houseRules: org!.houseRules,
    extraTerms: org!.agreementTerms,
  });
  return (
    <main className="mx-auto max-w-[720px] px-5 py-10 print:py-0">
      <article className="card p-8 md:p-10 print:border-0 print:p-0 print:shadow-none">
        <p className="text-[12px] uppercase tracking-[0.1em] text-graphite">Paying guest agreement</p>
        <h1 className="font-display mt-1 text-[36px] leading-tight">{org!.name}</h1>
        <ol className="mt-8 space-y-5">
          {sections.map((s, i) => (
            <li key={s.title}>
              <h2 className="text-[15px] font-semibold">
                {i + 1}. {s.title}
              </h2>
              <p className="mt-1 text-[14.5px] leading-relaxed text-ink/85">{s.body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 grid grid-cols-2 gap-8 border-t border-stone pt-6 text-[13.5px]">
          <div>
            <p className="text-graphite">Resident</p>
            {t.signatureDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.signatureDataUrl} alt="Resident's signature" className="my-2 h-16 dark:invert" />
            ) : (
              <div className="my-2 h-16" />
            )}
            <p className="font-medium">{t.name}</p>
            <p className="text-graphite">{t.agreementSignedAt ? `Signed electronically on ${fmtDate(t.agreementSignedAt)}` : "Not signed yet"}</p>
          </div>
          <div>
            <p className="text-graphite">For {org!.name}</p>
            <div className="my-2 h-16" />
            <p className="font-medium">{ownerUser?.name}</p>
          </div>
        </div>
      </article>
      <div className="no-print mt-4 flex justify-center">
        <PrintButton />
      </div>
    </main>
  );
}
