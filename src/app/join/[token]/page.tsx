import { and, eq, gt, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { getTenantSessionSoft } from "@/lib/auth";
import { agreementSections } from "@/lib/agreement";
import { bedLabel } from "@/lib/queries";
import { fmtDate, inr, todayIST } from "@/lib/format";
import { Logo } from "@/components/brand";
import { ToastProvider } from "@/components/client";
import { completeCheckIn } from "@/app/actions/tenant";
import { JoinWizard } from "./wizard";

export const metadata = { title: "Check in", robots: { index: false } };

export default async function Join({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const [inv] = await db
    .select()
    .from(schema.invites)
    .where(and(eq(schema.invites.token, token), isNull(schema.invites.usedByTenantId), gt(schema.invites.expiresAt, new Date())));
  if (!inv) {
    // The tenant who just used this link is sent straight to their app.
    const [used] = await db.select().from(schema.invites).where(eq(schema.invites.token, token));
    const me = await getTenantSessionSoft();
    if (used?.usedByTenantId && me?.tid === used.usedByTenantId) redirect("/t?welcome=1");
    return (
      <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-center px-6 text-center">
        <h1 className="font-display text-[32px]">This link has expired</h1>
        <p className="mt-2 text-graphite">Check-in links work once and for 7 days. Ask your PG for a new one.</p>
      </main>
    );
  }
  const [org] = await db.select().from(schema.orgs).where(eq(schema.orgs.id, inv.orgId));
  const [owner] = await db.select().from(schema.users).where(eq(schema.users.orgId, inv.orgId)).limit(1);
  const bed = await bedLabel(db, inv.bedId);
  const rent = inv.rent ?? 0;
  const deposit = inv.deposit ?? rent * 2;
  const sections = agreementSections({
    pg: org!.name,
    ownerName: owner?.name ?? org!.name,
    address: bed ? `${bed.property}, ${org!.address ?? ""}` : org!.address ?? "",
    tenant: "{name}",
    phone: "{phone}",
    room: bed ? `Room ${bed.room}, bed ${bed.bed}` : "the PG",
    rent,
    deposit,
    moveIn: inv.moveInDate ?? todayIST(),
    dueDay: org!.rentDueDay,
    lateFeePerDay: org!.lateFeePerDay,
    graceDays: org!.lateFeeGraceDays,
    noticeDays: org!.noticePeriodDays,
    electricityRate: org!.electricityRate,
    houseRules: org!.houseRules,
    extraTerms: org!.agreementTerms,
  });
  return (
    <ToastProvider>
      <main className="mx-auto min-h-dvh max-w-[480px] px-5 py-6">
        <Logo size={26} name={org!.name} />
        <div className="mt-6 rounded-[16px] bg-ink p-5 text-canvas">
          <p className="text-[13px] opacity-70">You&apos;re checking in to</p>
          <p className="font-display mt-0.5 text-[28px] leading-tight">{bed ? `${bed.property}` : org!.name}</p>
          <p className="mt-2 text-[14px] opacity-85">
            {bed && `Room ${bed.room} · Bed ${bed.bed} · `}
            {inr(rent)}/month · deposit {inr(deposit)}
            {inv.moveInDate && ` · from ${fmtDate(inv.moveInDate, { short: true })}`}
          </p>
        </div>
        <JoinWizard action={completeCheckIn.bind(null, token)} sections={sections} />
      </main>
    </ToastProvider>
  );
}
