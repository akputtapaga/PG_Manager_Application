"use client";

import { useState } from "react";
import { Link2, QrCode } from "lucide-react";
import { ActionForm, CopyButton, Submit, WhatsAppIcon, type ActionResult } from "@/components/client";
import { Card, Input, Select, buttonClass } from "@/components/ui";

type Bed = { id: string; label: string; rent: number };
type Act = (p: ActionResult, f: FormData) => Promise<ActionResult>;

export function NewTenantForm({ action, beds, defaultBed, today }: { action: Act; beds: Bed[]; defaultBed?: string; today: string }) {
  const first = beds.find((b) => b.id === defaultBed) ?? beds[0]!;
  const [rent, setRent] = useState(first.rent);
  const [deposit, setDeposit] = useState(first.rent * 2);
  return (
    <ActionForm action={action} className="space-y-5">
      <Section title="Bed and rent">
        <Select
          label="Bed"
          name="bedId"
          defaultValue={first.id}
          onChange={(e) => {
            const b = beds.find((x) => x.id === e.target.value);
            if (b) {
              setRent(b.rent);
              setDeposit(b.rent * 2);
            }
          }}
        >
          {beds.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
        </Select>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Rent / month (₹)" name="rent" inputMode="numeric" value={rent} onChange={(e) => setRent(Number(e.target.value.replace(/\D/g, "")))} required />
          <Input label="Move-in date" name="moveInDate" type="date" defaultValue={today} required />
          <Input label="Deposit (₹)" name="deposit" inputMode="numeric" value={deposit} onChange={(e) => setDeposit(Number(e.target.value.replace(/\D/g, "")))} />
          <Input label="Deposit received now (₹)" name="depositPaid" inputMode="numeric" placeholder="0" />
        </div>
      </Section>
      <Section title="Tenant">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Full name" name="name" autoComplete="off" required />
          <Input label="Mobile (WhatsApp)" name="phone" inputMode="tel" placeholder="98450 12345" required />
          <Input label="Email" name="email" type="email" />
          <Select label="Occupation" name="occupation" defaultValue="Working professional">
            <option>Working professional</option>
            <option>Student</option>
            <option>Other</option>
          </Select>
          <Input label="Company / college" name="workplace" />
          <Input label="Home town / address" name="homeAddress" />
        </div>
      </Section>
      <Section title="ID and emergency contact">
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="ID type" name="idType" defaultValue="Aadhaar">
            <option>Aadhaar</option>
            <option>PAN</option>
            <option>Driving licence</option>
            <option>Passport</option>
            <option>Voter ID</option>
          </Select>
          <Input label="ID number" name="idNumber" />
          <Input label="Emergency contact name" name="emergencyName" />
          <Input label="Emergency contact phone" name="emergencyPhone" inputMode="tel" />
        </div>
      </Section>
      <Submit size="lg" className="w-full sm:w-auto" pendingText="Adding…">
        Add tenant
      </Submit>
    </ActionForm>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-graphite">{title}</legend>
      {children}
    </fieldset>
  );
}

export function InviteBox({ action, beds, defaultBed, today, pg }: { action: Act; beds: Bed[]; defaultBed?: string; today: string; pg: string }) {
  const [res, setRes] = useState<{ link: string; wa: string } | null>(null);
  const [phone, setPhone] = useState("");
  const first = beds.find((b) => b.id === defaultBed) ?? beds[0]!;
  return (
    <Card className="p-5 md:p-6">
      <span className="grid size-10 place-items-center rounded-full bg-accent-soft text-accent">
        <QrCode className="size-5" />
      </span>
      <h2 className="font-display mt-3 text-[24px]">Online check-in</h2>
      <p className="mt-1 text-[14px] text-graphite">
        Send a link. The tenant fills their details, uploads Aadhaar and a selfie, signs the rental agreement and sets their app PIN. You just approve.
      </p>
      {res ? (
        <div className="mt-4 space-y-3">
          <p className="break-all rounded-[10px] bg-sunken px-3 py-2 text-[12.5px]" data-testid="invite-link">
            {res.link}
          </p>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={res.link} />
            {phone.replace(/\D/g, "").length >= 10 && (
              <a href={res.wa} target="_blank" className={buttonClass("success", "sm")}>
                <WhatsAppIcon className="size-4" /> Send on WhatsApp
              </a>
            )}
          </div>
        </div>
      ) : (
        <ActionForm action={action} onDone={(r) => setRes({ link: String(r?.data?.link), wa: String(r?.data?.wa) })} className="mt-4 space-y-3">
          <ActionInviteFields beds={beds} first={first} today={today} phone={phone} setPhone={setPhone} />
          <Submit variant="secondary" className="w-full">
            <Link2 className="size-4" /> Create check-in link
          </Submit>
          <p className="text-center text-[12px] text-faint">Link works for 7 days · {pg}</p>
        </ActionForm>
      )}
    </Card>
  );
}

function ActionInviteFields({ beds, first, today, phone, setPhone }: { beds: Bed[]; first: Bed; today: string; phone: string; setPhone: (s: string) => void }) {
  const [rent, setRent] = useState(first.rent);
  return (
    <>
      <Select
        label="Bed"
        name="bedId"
        defaultValue={first.id}
        onChange={(e) => setRent(beds.find((b) => b.id === e.target.value)?.rent ?? rent)}
      >
        {beds.map((b) => (
          <option key={b.id} value={b.id}>
            {b.label}
          </option>
        ))}
      </Select>
      <div className="grid grid-cols-2 gap-3">
        <Input label="Rent (₹)" name="rent" inputMode="numeric" value={rent} onChange={(e) => setRent(Number(e.target.value.replace(/\D/g, "")))} />
        <Input label="Deposit (₹)" name="deposit" inputMode="numeric" defaultValue={first.rent * 2} key={first.id} />
      </div>
      <Input label="Move-in date" name="moveInDate" type="date" defaultValue={today} />
      <Input label="Tenant's WhatsApp number" name="phone" inputMode="tel" placeholder="Optional" value={phone} onChange={(e) => setPhone(e.target.value)} />
    </>
  );
}
