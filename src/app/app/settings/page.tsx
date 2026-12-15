import Link from "next/link";
import { eq } from "drizzle-orm";
import { ArrowRight, Building2, Check, FileUp, X } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { schema } from "@/db";
import { Card, Input, PageHeader, SectionTitle, Textarea } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { addStaff, changePassword, removeStaff, resetStaffPassword, updateOrg } from "@/app/actions/owner";
import { ActionButton, RevealAction } from "@/components/owner-buttons";

export const metadata = { title: "Settings" };

export default async function Settings() {
  const { org, user, db } = await requireOwner();
  const staff = await db.select().from(schema.users).where(eq(schema.users.orgId, org.id));
  const isOwner = user.role === "owner";
  const checks = [
    ["Database", process.env.DATABASE_URL ? "Postgres (DATABASE_URL)" : "Local demo database (PGlite)", !!process.env.DATABASE_URL],
    ["WhatsApp", "Tap-to-send: opens WhatsApp with the message typed in (free)", true],
    ["Payments", "UPI straight to the owner + owner confirms (free)", true],
    ["File storage", process.env.SUPABASE_URL ? "Supabase Storage" : "This server's disk (.data/uploads)", !!process.env.SUPABASE_URL],
    ["Daily automation", process.env.CRON_SECRET ? "Cron secret set" : "Set CRON_SECRET and a daily cron", !!process.env.CRON_SECRET],
  ] as const;

  return (
    <>
      <PageHeader title="Settings" sub={org.name} />
      <Link href="/app/settings/properties" className="card mb-6 flex items-center gap-4 p-5 transition hover:shadow-float">
        <span className="grid size-11 place-items-center rounded-full bg-sunken">
          <Building2 className="size-5" />
        </span>
        <div className="flex-1">
          <p className="text-[15px] font-medium">Properties, rooms & beds</p>
          <p className="text-[13.5px] text-graphite">Add buildings, rooms, sharing and rent. Edit your public listing page.</p>
        </div>
        <ArrowRight className="size-5 text-faint" />
      </Link>
      {isOwner && (
        <Link href="/app/settings/import" className="card -mt-3 mb-6 flex items-center gap-4 p-5 transition hover:shadow-float">
          <span className="grid size-11 place-items-center rounded-full bg-sunken">
            <FileUp className="size-5" />
          </span>
          <div className="flex-1">
            <p className="text-[15px] font-medium">Import tenants from Excel</p>
            <p className="text-[13.5px] text-graphite">Moving from a register or spreadsheet? Upload everyone at once.</p>
          </div>
          <ArrowRight className="size-5 text-faint" />
        </Link>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0">
          <SectionTitle>Business & rent rules</SectionTitle>
          <Card className="p-5 md:p-6">
            <ActionForm action={updateOrg} className="space-y-5">
              <fieldset disabled={!isOwner} className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input label="Business name" name="name" defaultValue={org.name} required />
                  <Input label="Phone" name="phone" defaultValue={org.phone ?? ""} />
                  <Input label="Email" name="email" defaultValue={org.email ?? ""} />
                  <Input label="Address" name="address" defaultValue={org.address ?? ""} />
                </div>
                <div className="rounded-[14px] bg-sunken p-4">
                  <p className="mb-3 text-[14px] font-medium">UPI for rent payments</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="UPI ID" name="upiId" defaultValue={org.upiId ?? ""} placeholder="yourname@okaxis" hint="Money goes straight to you" />
                    <Input label="Name shown in UPI apps" name="upiName" defaultValue={org.upiName ?? org.name} />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input label="Rent due day" name="rentDueDay" type="number" min={1} max={28} defaultValue={org.rentDueDay} hint="of each month" />
                  <Input label="Late fee / day (₹)" name="lateFeePerDay" type="number" min={0} defaultValue={org.lateFeePerDay} />
                  <Input label="Grace days" name="lateFeeGraceDays" type="number" min={0} defaultValue={org.lateFeeGraceDays} />
                  <Input label="Late fee cap (₹)" name="lateFeeCap" type="number" min={0} defaultValue={org.lateFeeCap} />
                  <Input label="Electricity ₹/unit" name="electricityRate" type="number" step="0.5" min={0} defaultValue={org.electricityRate / 100} />
                  <Input label="Notice period (days)" name="noticePeriodDays" type="number" min={0} defaultValue={org.noticePeriodDays} />
                  <Input label="Food charge / month (₹)" name="foodCharge" type="number" min={0} defaultValue={org.foodCharge} hint="0 = in rent" />
                </div>
                <Textarea label="House rules (shown to tenants and in the agreement)" name="houseRules" defaultValue={org.houseRules ?? ""} rows={4} />
                <Textarea
                  label="Extra agreement terms (optional)"
                  name="agreementTerms"
                  defaultValue={org.agreementTerms ?? ""}
                  rows={3}
                  placeholder="Anything to add to the standard rental agreement"
                />
              </fieldset>
              {isOwner && <Submit>Save settings</Submit>}
            </ActionForm>
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <section>
            <SectionTitle>Connections</SectionTitle>
            <Card className="divide-y divide-stone">
              {checks.map(([k, v, on]) => (
                <div key={k} className="flex items-center gap-3 px-4 py-3">
                  <span className={"grid size-6 place-items-center rounded-full " + (on ? "bg-paid-soft text-paid" : "bg-sunken text-faint")}>
                    {on ? <Check className="size-3.5" /> : <X className="size-3.5" />}
                  </span>
                  <div className="text-[14px]">
                    <p className="font-medium">{k}</p>
                    <p className="text-[12.5px] text-graphite">{v}</p>
                  </div>
                </div>
              ))}
              <p className="px-4 py-3 text-[12.5px] text-faint">These are set in the server environment. See the setup guide.</p>
            </Card>
          </section>

          <section>
            <SectionTitle>Team</SectionTitle>
            <Card className="p-5">
              <ul className="mb-4 divide-y divide-stone text-[14px]">
                {staff.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-2 py-2.5">
                    <span className="min-w-0 flex-1">
                      {s.name} <span className="text-[12.5px] text-graphite">· {s.email}</span>
                    </span>
                    <span className="text-[12.5px] capitalize text-graphite">{s.role}</span>
                    {isOwner && s.role === "manager" && (
                      <span className="flex w-full justify-end gap-1.5">
                        <RevealAction action={resetStaffPassword.bind(null, s.id)} label="Reset password" prefix="New password" />
                        <ActionButton action={removeStaff.bind(null, s.id)} variant="ghost" confirm={`Remove ${s.name}'s login?`}>
                          Remove
                        </ActionButton>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {isOwner && (
                <ActionForm action={addStaff} className="space-y-3 border-t border-stone pt-4" resetOnSuccess>
                  <p className="text-[13.5px] text-graphite">Add a manager or warden. They can do everything except change settings and delete.</p>
                  <Input label="Name" name="name" required />
                  <Input label="Email" name="email" type="email" required />
                  <Input label="Password" name="password" type="password" minLength={8} required />
                  <Submit variant="secondary">Add manager</Submit>
                </ActionForm>
              )}
            </Card>
          </section>

          <section>
            <SectionTitle>Your password</SectionTitle>
            <Card className="p-5">
              <ActionForm action={changePassword} className="space-y-3" resetOnSuccess>
                <Input label="Current password" name="current" type="password" required />
                <Input label="New password" name="next" type="password" minLength={8} required />
                <Submit variant="secondary">Change password</Submit>
              </ActionForm>
            </Card>
          </section>
        </div>
      </div>
    </>
  );
}
