"use client";

import { useState } from "react";
import { Plus, Trash2, IndianRupee } from "lucide-react";
import { ActionForm, SheetButton, Submit, type ActionResult } from "./client";
import { Input, Select, Textarea, buttonClass } from "./ui";

type Act = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
const inr = (n: number) => `₹${new Intl.NumberFormat("en-IN").format(n)}`;

export function PaymentSheetButton({
  action,
  tenantId,
  invoiceId,
  balance,
  name,
  label = "Record payment",
  variant = "secondary",
  size = "sm",
  kind = "rent",
}: {
  action: Act;
  tenantId: string;
  invoiceId?: string;
  balance: number;
  name: string;
  label?: string;
  variant?: "primary" | "secondary" | "success" | "ghost";
  size?: "sm" | "md";
  kind?: "rent" | "deposit";
}) {
  return (
    <SheetButton label={label} title={kind === "deposit" ? "Deposit received" : "Record payment"} variant={variant} size={size} icon={<IndianRupee className="size-4" />}>
      {(close) => (
        <ActionForm action={action} onDone={close} className="space-y-4">
          <p className="text-[14px] text-graphite">
            {name}
            {balance > 0 && (
              <>
                {" "}
                · balance <span className="num font-medium text-ink">{inr(balance)}</span>
              </>
            )}
          </p>
          <input type="hidden" name="tenantId" value={tenantId} />
          {invoiceId && <input type="hidden" name="invoiceId" value={invoiceId} />}
          <input type="hidden" name="kind" value={kind} />
          <Input label="Amount received (₹)" name="amount" inputMode="numeric" defaultValue={balance || ""} required autoFocus />
          <Select label="Paid by" name="method" defaultValue="upi">
            <option value="upi">UPI (GPay, PhonePe, Paytm)</option>
            <option value="cash">Cash</option>
            <option value="bank">Bank transfer</option>
          </Select>
          <Input label="UPI / transaction reference" name="reference" placeholder="Optional" />
          <Submit variant="success" size="lg" className="w-full" pendingText="Saving…">
            Save & issue receipt
          </Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}

export function ChargeSheetButton({ action, invoiceId }: { action: Act; invoiceId: string }) {
  return (
    <SheetButton label={<span className="sr-only 2xl:not-sr-only">Add charge</span>} title="Add a charge to this bill" size="sm" variant="ghost" icon={<Plus className="size-4" />}>
      {(close) => (
        <ActionForm action={action} onDone={close} className="space-y-4">
          <input type="hidden" name="invoiceId" value={invoiceId} />
          <Input label="What for" name="label" placeholder="Laundry, damage, extra guest…" required />
          <Input label="Amount (₹)" name="amount" inputMode="numeric" required />
          <Submit className="w-full">Add to bill</Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}

export function NoticeSheetButton({ action, tenantId, defaultDate, name }: { action: Act; tenantId: string; defaultDate: string; name: string }) {
  return (
    <SheetButton label="Record notice" title="Notice to vacate">
      {(close) => (
        <ActionForm action={action} onDone={close} className="space-y-4">
          <p className="text-[14px] text-graphite">{name} is leaving. The bed shows as “Leaving” so you can line up the next tenant.</p>
          <input type="hidden" name="tenantId" value={tenantId} />
          <Input label="Last day" type="date" name="moveOutDate" defaultValue={defaultDate} required />
          <Submit className="w-full">Save notice</Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}

export function MoveOutSheetButton({
  action,
  tenantId,
  depositPaid,
  dues,
  today,
}: {
  action: Act;
  tenantId: string;
  depositPaid: number;
  dues: number;
  today: string;
}) {
  const [rows, setRows] = useState<{ label: string; amount: string }[]>([{ label: "Room painting / cleaning", amount: "" }]);
  const ded = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const refund = depositPaid - ded - dues;
  return (
    <SheetButton label="Move out & settle" title="Final settlement" variant="danger" wide>
      {(close) => (
        <ActionForm action={action} onDone={close} className="space-y-4">
          <input type="hidden" name="tenantId" value={tenantId} />
          <Input label="Move-out date" type="date" name="moveOutDate" defaultValue={today} required />
          <div>
            <p className="mb-2 text-[13px] font-medium">Deductions from deposit</p>
            <div className="space-y-2">
              {rows.map((r, i) => (
                <div key={i} className="flex gap-2">
                  <Input name="dedLabel" value={r.label} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} aria-label="Deduction" />
                  <Input
                    name="dedAmount"
                    inputMode="numeric"
                    placeholder="₹0"
                    className="w-28"
                    value={r.amount}
                    onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value.replace(/\D/g, "") } : x)))}
                    aria-label="Amount"
                  />
                  <button type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))} className="px-2 text-graphite" aria-label="Remove">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setRows([...rows, { label: "", amount: "" }])} className={buttonClass("ghost", "sm") + " mt-2"}>
              <Plus className="size-4" /> Add deduction
            </button>
          </div>
          <div className="space-y-1.5 rounded-[14px] bg-sunken p-4 text-[14px]">
            <Row k="Deposit held" v={inr(depositPaid)} />
            <Row k="Deductions" v={`-${inr(ded)}`} />
            <Row k="Unpaid rent" v={`-${inr(dues)}`} />
            <div className="my-2 h-px bg-stone-strong" />
            <Row k={refund >= 0 ? "Refund to tenant" : "Tenant still owes"} v={inr(Math.abs(refund))} strong />
          </div>
          {refund > 0 && (
            <Select label="Refund paid by" name="method" defaultValue="upi">
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank transfer</option>
            </Select>
          )}
          <Submit variant="danger" size="lg" className="w-full" pendingText="Settling…">
            Confirm move-out
          </Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}
function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className={"flex justify-between " + (strong ? "text-[16px] font-semibold" : "text-graphite")}>
      <span>{k}</span>
      <span className="num text-ink">{v}</span>
    </div>
  );
}

export function ChangeBedSheetButton({
  action,
  tenantId,
  beds,
  rent,
}: {
  action: Act;
  tenantId: string;
  beds: { id: string; label: string; rent: number }[];
  rent: number;
}) {
  return (
    <SheetButton label="Change bed" title="Move to another bed">
      {(close) => (
        <ActionForm action={action} onDone={close} className="space-y-4">
          <input type="hidden" name="tenantId" value={tenantId} />
          {beds.length ? (
            <>
              <Select label="New bed" name="bedId" required>
                {beds.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label} · {inr(b.rent)}
                  </option>
                ))}
              </Select>
              <Input label="New rent (₹/month)" name="rent" inputMode="numeric" defaultValue={rent} />
              <Submit className="w-full">Move</Submit>
            </>
          ) : (
            <p className="text-[14px] text-graphite">No vacant beds right now.</p>
          )}
        </ActionForm>
      )}
    </SheetButton>
  );
}

export function AnnouncementSheetButton({ action, properties }: { action: Act; properties: { id: string; name: string }[] }) {
  return (
    <SheetButton label="Post notice" title="Notice for tenants" variant="secondary">
      {(close) => (
        <ActionForm action={action} onDone={close} className="space-y-4">
          <Select label="Who sees it" name="propertyId" defaultValue="">
            <option value="">All properties</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Input label="Title" name="title" placeholder="Water off on Sunday" required />
          <Textarea label="Message" name="body" required />
          <Submit className="w-full">Post to tenant app</Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}
