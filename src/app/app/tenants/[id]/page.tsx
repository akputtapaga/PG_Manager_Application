import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { ArrowLeft, FileSignature, IdCard, Phone, ShieldCheck, ExternalLink } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { schema } from "@/db";
import { bedLabel, getVacantBeds } from "@/lib/queries";
import { addDays } from "@/lib/billing";
import { fmtDate, fmtPeriod, inr, kindLabel, methodLabel, timeAgo, todayIST } from "@/lib/format";
import { Avatar, Card, Chip, Input, Select, SectionTitle, buttonClass, cx } from "@/components/ui";
import { ActionForm, SheetEditButton, Submit, WhatsAppButton } from "./client";
import { ActionButton, RevealAction } from "@/components/owner-buttons";
import { ChangeBedSheetButton, MoveOutSheetButton, NoticeSheetButton, PaymentSheetButton } from "@/components/forms";
import {
  approveCheckIn,
  cancelNotice,
  changeBed,
  giveNotice,
  moveOut,
  recordPaymentAction,
  resetTenantPin,
  sendReceipt,
  sendReminder,
  sendWelcome,
  updateTenant,
} from "@/app/actions/owner";

export const metadata = { title: "Tenant" };

export default async function TenantPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pin?: string }> }) {
  const { org, db } = await requireOwner();
  const { id } = await params;
  const sp = await searchParams;
  const [t] = await db.select().from(schema.tenants).where(and(eq(schema.tenants.id, id), eq(schema.tenants.orgId, org.id)));
  if (!t) notFound();
  const today = todayIST();
  const [bed, invs, pays, complaints, vacant] = await Promise.all([
    bedLabel(db, t.bedId),
    db.select().from(schema.invoices).where(eq(schema.invoices.tenantId, t.id)).orderBy(desc(schema.invoices.period)),
    db.select().from(schema.payments).where(eq(schema.payments.tenantId, t.id)).orderBy(desc(schema.payments.paidAt)),
    db.select().from(schema.complaints).where(eq(schema.complaints.tenantId, t.id)).orderBy(desc(schema.complaints.createdAt)).limit(5),
    getVacantBeds(db, org.id),
  ]);
  const open = invs.filter((i) => i.status === "unpaid" || i.status === "partial").sort((a, b) => a.period.localeCompare(b.period));
  const balance = open.reduce((a, i) => a + i.total - i.paid, 0);
  const living = t.status !== "exited";

  return (
    <div className="space-y-6">
      <Link href="/app/tenants" className="inline-flex items-center gap-1.5 text-[14px] text-graphite hover:text-ink">
        <ArrowLeft className="size-4" /> Tenants
      </Link>

      {sp.pin && (
        <div className="pop rounded-[14px] border border-accent/30 bg-accent-soft p-4 text-[14.5px]">
          Tenant app PIN for {t.name.split(" ")[0]}: <span className="num text-[18px] font-semibold tracking-[0.2em] text-accent">{sp.pin}</span>
          <span className="ml-2 text-graphite">Share it with them; they log in at /t/login with their mobile number.</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4">
        {t.photoKey ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/files/${t.photoKey}`} alt="" className="size-16 rounded-full object-cover" />
        ) : (
          <Avatar name={t.name} size={64} />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[34px] leading-tight">{t.name}</h1>
          <p className="text-[14.5px] text-graphite">
            {bed ? `Room ${bed.room}-${bed.bed} · ${bed.property}` : "No bed"} · {inr(t.rent)}/month
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {t.status === "onboarding" && <ActionButton action={approveCheckIn.bind(null, t.id)} variant="primary" size="md">Approve check-in</ActionButton>}
          <a href={`tel:+91${t.phone}`} className={buttonClass("secondary", "md")}>
            <Phone className="size-4" /> {t.phone.replace(/(\d{5})(\d{5})/, "$1 $2")}
          </a>
          <WhatsAppButton action={sendWelcome.bind(null, t.id)} label="Send app link" size="md" />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Card className="flex flex-wrap items-center gap-4 p-5">
            <div className="flex-1">
              <p className="text-[13px] text-graphite">Balance due</p>
              <p className={cx("font-display num text-[40px] leading-tight", balance > 0 ? "text-ink" : "text-paid")} data-testid="balance">
                {balance > 0 ? inr(balance) : "All paid"}
              </p>
              {open[0] && <p className="text-[13px] text-graphite">Oldest unpaid: {fmtPeriod(open[0].period)}, due {fmtDate(open[0].dueDate)}</p>}
            </div>
            {open[0] && living && (
              <div className="flex flex-wrap gap-2">
                <WhatsAppButton action={sendReminder.bind(null, open[0].id)} label="Remind" size="md" />
                <PaymentSheetButton action={recordPaymentAction} tenantId={t.id} invoiceId={open[0].id} balance={open[0].total - open[0].paid} name={t.name} variant="success" size="md" />
              </div>
            )}
          </Card>

          <section>
            <SectionTitle>Bills</SectionTitle>
            <Card className="divide-y divide-stone">
              {invs.length === 0 && <p className="p-5 text-[14px] text-graphite">No bills yet.</p>}
              {invs.map((i) => (
                <details key={i.id} className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 hover:bg-sunken/50">
                    <div className="flex-1">
                      <p className="text-[14.5px] font-medium">{fmtPeriod(i.period)}</p>
                      <p className="text-[12.5px] text-graphite">
                        {i.number} · due {fmtDate(i.dueDate, { short: true })}
                      </p>
                    </div>
                    <p className="num font-semibold">{inr(i.total)}</p>
                    <Chip tone={i.status === "paid" ? "paid" : i.dueDate < today ? "overdue" : "due"}>
                      {i.status === "paid" ? "Paid" : i.dueDate < today ? "Overdue" : i.status === "partial" ? "Part paid" : "Due"}
                    </Chip>
                  </summary>
                  <div className="space-y-1.5 bg-sunken/50 px-4 py-3 text-[13.5px]">
                    {i.lines.map((l, n) => (
                      <div key={n} className="flex justify-between">
                        <span className="text-graphite">{l.label}</span>
                        <span className="num">{inr(l.amount)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between border-t border-stone pt-1.5 font-medium">
                      <span>Paid</span>
                      <span className="num">{inr(i.paid)}</span>
                    </div>
                    <a href={`/pay/${i.publicToken}`} target="_blank" className="inline-flex items-center gap-1 pt-1 text-[13px] text-accent">
                      Open bill <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                </details>
              ))}
            </Card>
          </section>

          <section>
            <SectionTitle>Payments & receipts</SectionTitle>
            <Card className="divide-y divide-stone">
              {pays.length === 0 && <p className="p-5 text-[14px] text-graphite">No payments yet.</p>}
              {pays.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-medium">
                      {kindLabel(p.kind)} · {methodLabel(p.method)}
                      {p.note && <span className="font-normal text-graphite"> · {p.note}</span>}
                    </p>
                    <p className="text-[12.5px] text-graphite">
                      {fmtDate(p.paidAt)} {p.receiptNo && `· ${p.receiptNo}`} {p.reference && `· ref ${p.reference}`}
                    </p>
                  </div>
                  {p.status !== "confirmed" && <Chip tone={p.status} />}
                  <p className={cx("num font-semibold", p.kind === "refund" ? "text-graphite" : "text-paid")}>
                    {p.kind === "refund" ? "-" : "+"}
                    {inr(p.amount)}
                  </p>
                  {p.status === "confirmed" && (
                    <div className="flex gap-1">
                      <a href={`/receipt/${p.publicToken}`} target="_blank" className={buttonClass("ghost", "sm")}>
                        Receipt
                      </a>
                      <WhatsAppButton action={sendReceipt.bind(null, p.id)} label="Send" />
                    </div>
                  )}
                </div>
              ))}
            </Card>
          </section>
        </div>

        <div className="min-w-0 space-y-6">
          <section>
            <SectionTitle>Stay</SectionTitle>
            <Card className="space-y-3 p-5 text-[14px]">
              <Row k="Status">
                {t.status === "notice" ? <Chip tone="notice">Leaving {fmtDate(t.moveOutDate, { short: true })}</Chip> : <Chip tone={t.status} />}
              </Row>
              <Row k="Moved in">{fmtDate(t.moveInDate)}</Row>
              {t.moveOutDate && <Row k={t.status === "exited" ? "Moved out" : "Last day"}>{fmtDate(t.moveOutDate)}</Row>}
              <Row k="Deposit">
                <span className="num">
                  {inr(t.depositPaid)} <span className="text-graphite">of {inr(t.deposit)}</span>
                </span>
              </Row>
              {t.exitSettlement && (
                <Row k="Settlement">
                  <span className="num">{t.exitSettlement.refund >= 0 ? `Refunded ${inr(t.exitSettlement.refund)}` : `Owes ${inr(-t.exitSettlement.refund)}`}</span>
                </Row>
              )}
              {living && (
                <div className="flex flex-wrap gap-2 border-t border-stone pt-4">
                  {t.depositPaid < t.deposit && (
                    <PaymentSheetButton action={recordPaymentAction} tenantId={t.id} balance={t.deposit - t.depositPaid} name={t.name} kind="deposit" label="Deposit received" />
                  )}
                  {t.status === "notice" ? (
                    <ActionButton action={cancelNotice.bind(null, t.id)}>Withdraw notice</ActionButton>
                  ) : (
                    <NoticeSheetButton action={giveNotice} tenantId={t.id} name={t.name} defaultDate={addDays(today, org.noticePeriodDays)} />
                  )}
                  <ChangeBedSheetButton action={changeBed} tenantId={t.id} beds={vacant} rent={t.rent} />
                  <MoveOutSheetButton action={moveOut} tenantId={t.id} depositPaid={t.depositPaid} dues={balance} today={t.moveOutDate ?? today} />
                </div>
              )}
            </Card>
          </section>

          <section>
            <SectionTitle>KYC & agreement</SectionTitle>
            <Card className="space-y-4 p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-full bg-sunken">
                  <IdCard className="size-[18px]" />
                </span>
                <div className="flex-1 text-[14px]">
                  <p className="font-medium">{t.idType ?? "ID"} {t.idNumber ?? "not added"}</p>
                  <p className="text-[12.5px] text-graphite">{t.kycVerified ? "Verified" : "Not verified yet"}</p>
                </div>
                {t.kycVerified && <ShieldCheck className="size-5 text-paid" />}
              </div>
              {(t.idDocKey || t.photoKey) && (
                <div className="flex gap-2">
                  {t.photoKey && (
                    <a href={`/api/files/${t.photoKey}`} target="_blank">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/files/${t.photoKey}`} alt="Selfie" className="h-20 w-20 rounded-[10px] border border-stone object-cover" />
                    </a>
                  )}
                  {t.idDocKey && (
                    <a href={`/api/files/${t.idDocKey}`} target="_blank" className="grid h-20 w-28 place-items-center overflow-hidden rounded-[10px] border border-stone bg-sunken text-[12px] text-graphite">
                      {t.idDocKey.endsWith(".pdf") ? (
                        "ID (PDF)"
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/api/files/${t.idDocKey}`} alt="ID document" className="h-full w-full object-cover" />
                      )}
                    </a>
                  )}
                </div>
              )}
              <div className="flex items-center gap-3 border-t border-stone pt-4">
                <span className="grid size-9 place-items-center rounded-full bg-sunken">
                  <FileSignature className="size-[18px]" />
                </span>
                <div className="flex-1 text-[14px]">
                  <p className="font-medium">Rental agreement</p>
                  <p className="text-[12.5px] text-graphite">{t.agreementSignedAt ? `Signed ${timeAgo(t.agreementSignedAt)}` : "Not signed"}</p>
                </div>
                <a href={`/agreement/${t.id}`} target="_blank" className={buttonClass("secondary", "sm")}>
                  View
                </a>
              </div>
            </Card>
          </section>

          <section>
            <SectionTitle>Details</SectionTitle>
            <Card className="space-y-2.5 p-5 text-[14px]">
              <Row k="Email">{t.email ?? "—"}</Row>
              <Row k="Work / college">{[t.occupation, t.workplace].filter(Boolean).join(", ") || "—"}</Row>
              <Row k="Home">{t.homeAddress ?? "—"}</Row>
              <Row k="Emergency">{t.emergencyName ? `${t.emergencyName} · ${t.emergencyPhone ?? ""}` : "—"}</Row>
              <div className="flex flex-wrap gap-2 border-t border-stone pt-4">
                <SheetEditButton title="Edit tenant">
                  <ActionForm action={updateTenant} className="space-y-3">
                    <input type="hidden" name="id" value={t.id} />
                    <Input label="Name" name="name" defaultValue={t.name} required />
                    <Input label="Mobile" name="phone" defaultValue={t.phone} required />
                    <Input label="Email" name="email" defaultValue={t.email ?? ""} />
                    <div className="grid grid-cols-2 gap-3">
                      <Input label="Rent (₹)" name="rent" defaultValue={t.rent} />
                      <Input label="Deposit (₹)" name="deposit" defaultValue={t.deposit} />
                    </div>
                    <Input label="Occupation" name="occupation" defaultValue={t.occupation ?? ""} />
                    <Input label="Company / college" name="workplace" defaultValue={t.workplace ?? ""} />
                    <Input label="Home address" name="homeAddress" defaultValue={t.homeAddress ?? ""} />
                    <div className="grid grid-cols-2 gap-3">
                      <Input label="Emergency name" name="emergencyName" defaultValue={t.emergencyName ?? ""} />
                      <Input label="Emergency phone" name="emergencyPhone" defaultValue={t.emergencyPhone ?? ""} />
                      <Select label="ID type" name="idType" defaultValue={t.idType ?? "Aadhaar"}>
                        <option>Aadhaar</option>
                        <option>PAN</option>
                        <option>Driving licence</option>
                        <option>Passport</option>
                        <option>Voter ID</option>
                      </Select>
                      <Input label="ID number" name="idNumber" defaultValue={t.idNumber ?? ""} />
                    </div>
                    <Submit className="w-full">Save</Submit>
                  </ActionForm>
                </SheetEditButton>
                {living && <RevealAction action={resetTenantPin.bind(null, t.id)} label="Reset app PIN" />}
              </div>
            </Card>
          </section>

          {complaints.length > 0 && (
            <section>
              <SectionTitle>Complaints</SectionTitle>
              <Card className="divide-y divide-stone">
                {complaints.map((c) => (
                  <div key={c.id} className="flex items-center gap-3 px-4 py-3 text-[14px]">
                    <p className="flex-1">
                      <span className="font-medium">{c.category}</span> · <span className="text-graphite">{c.description}</span>
                    </p>
                    <Chip tone={c.status} />
                  </div>
                ))}
              </Card>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-graphite">{k}</span>
      <span className="text-right">{children}</span>
    </div>
  );
}
