"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Phone, Snowflake, UserPlus, Link2, ArrowRight, Clock } from "lucide-react";
import type { RoomCell, BedCell } from "@/lib/queries";
import { Avatar, Chip, Input, LinkButton, Select, buttonClass, cx } from "./ui";
import { ActionForm, Sheet, Submit, WhatsAppButton, CopyButton, type ActionResult } from "./client";

const fill: Record<BedCell["state"], string> = {
  paid: "bg-paid-soft border-paid/25 text-paid",
  due: "bg-due-soft border-due/30 text-due",
  overdue: "bg-overdue-soft border-overdue/35 text-overdue",
  vacant: "hatch bg-paper border-dashed border-stone-strong text-faint",
  onboarding: "bg-accent-soft border-accent/30 text-accent",
  notice: "bg-sunken text-notice",
};
const legend: [BedCell["state"] | "notice", string][] = [
  ["paid", "Paid"],
  ["due", "Due"],
  ["overdue", "Overdue"],
  ["vacant", "Vacant"],
  ["notice", "Leaving"],
];
const inr = (n: number) => `₹${new Intl.NumberFormat("en-IN").format(n)}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const d = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

export function BedMap({
  rooms,
  actions,
}: {
  rooms: RoomCell[];
  actions: {
    remind: (invoiceId: string) => Promise<{ ok: boolean; link?: string; error?: string }>;
    pay: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
    invite: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  };
}) {
  const [sel, setSel] = useState<{ bed: BedCell; room: RoomCell } | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const counts = useMemo(() => {
    const c: Record<string, number> = { paid: 0, due: 0, overdue: 0, vacant: 0, notice: 0, onboarding: 0 };
    for (const r of rooms) for (const b of r.beds) {
      c[b.state]++;
      if (b.notice) c.notice++;
    }
    return c;
  }, [rooms]);
  const floors = useMemo(() => {
    const m = new Map<number, RoomCell[]>();
    for (const r of rooms) m.set(r.floor, [...(m.get(r.floor) ?? []), r]);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [rooms]);
  const match = (b: BedCell) => !filter || (filter === "notice" ? b.notice : b.state === filter);

  return (
    <>
      <div className="mb-5 flex flex-wrap gap-2" role="toolbar" aria-label="Filter beds">
        {legend.map(([k, label]) => (
          <button
            key={k}
            onClick={() => setFilter(filter === k ? null : k)}
            className={cx(
              "flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13.5px] transition",
              filter === k ? "border-ink bg-ink text-canvas" : "border-stone-strong bg-paper text-ink hover:bg-sunken",
            )}
          >
            <span className={cx("size-3 rounded-[4px] border", fill[k as BedCell["state"]] ?? "", k === "notice" && "bg-notice/40 border-notice/40")} />
            {label}
            <span className="num text-graphite">{counts[k] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="space-y-8">
        {floors.map(([floor, rs]) => (
          <section key={floor}>
            <h3 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-graphite">
              {floor === 0 ? "Ground floor" : `Floor ${floor}`}
            </h3>
            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {rs.map((r) => (
                <div key={r.id} className="card p-3">
                  <div className="mb-2.5 flex items-center justify-between px-0.5">
                    <p className="text-[15px] font-semibold">
                      {r.name}
                      {r.ac && <Snowflake className="ml-1 inline size-3.5 text-graphite" aria-label="AC" />}
                    </p>
                    <p className="num text-[12px] text-graphite">{inr(r.rent)}</p>
                  </div>
                  <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(r.beds.length, 3)}, minmax(0,1fr))` }}>
                    {r.beds.map((b) => (
                      <button
                        key={b.bedId}
                        data-testid={`bed-${r.name}-${b.label}`}
                        data-state={b.state}
                        onClick={() => {
                          setInviteLink(null);
                          setSel({ bed: b, room: r });
                        }}
                        className={cx(
                          "relative flex h-[62px] flex-col items-start justify-between rounded-[10px] border p-2 text-left transition hover:-translate-y-0.5 hover:shadow-subtle focus-visible:ring-4 focus-visible:ring-accent/25 focus-visible:outline-none",
                          fill[b.state],
                          !match(b) && "opacity-25",
                        )}
                        aria-label={`Bed ${r.name}-${b.label}: ${b.tenant ? `${b.tenant.name}, ${b.state}` : "vacant"}`}
                      >
                        <span className="text-[11px] font-semibold opacity-80">{b.label}</span>
                        <span className="w-full truncate text-[12px] font-medium text-ink">
                          {b.tenant ? b.tenant.name.split(" ")[0] : "Vacant"}
                        </span>
                        {b.notice && <Clock className="absolute top-1.5 right-1.5 size-3.5 text-notice" aria-label="Leaving" />}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <Sheet open={!!sel} onClose={() => setSel(null)} title={sel ? `Room ${sel.room.name} · Bed ${sel.bed.label}` : ""}>
        {sel && !sel.bed.tenant && (
          <div className="space-y-5">
            <div className="hatch rounded-[14px] border border-dashed border-stone-strong p-5">
              <p className="font-display text-2xl">Vacant bed</p>
              <p className="mt-1 text-[14px] text-graphite">
                {sel.room.sharing}-sharing{sel.room.ac ? ", AC" : ""} · {inr(sel.room.rent)}/month
              </p>
            </div>
            <LinkButton href={`/app/tenants/new?bed=${sel.bed.bedId}`} variant="primary" size="lg" className="w-full">
              <UserPlus className="size-4" /> Add tenant to this bed
            </LinkButton>
            <div className="rounded-[14px] border border-stone p-4">
              <p className="text-[14.5px] font-medium">Or send a self check-in link</p>
              <p className="mt-0.5 text-[13px] text-graphite">The tenant fills details, uploads Aadhaar and signs the agreement on their phone.</p>
              {inviteLink ? (
                <div className="mt-3 space-y-2">
                  <p className="break-all rounded-[10px] bg-sunken px-3 py-2 text-[12.5px]">{inviteLink}</p>
                  <CopyButton text={inviteLink} />
                </div>
              ) : (
                <ActionForm action={actions.invite} onDone={(r) => setInviteLink(String(r?.data?.link ?? ""))} className="mt-3 flex gap-2">
                  <input type="hidden" name="bedId" value={sel.bed.bedId} />
                  <input type="hidden" name="rent" value={sel.room.rent} />
                  <input type="hidden" name="deposit" value={sel.room.rent * 2} />
                  <Submit variant="secondary" size="sm">
                    <Link2 className="size-4" /> Create link
                  </Submit>
                </ActionForm>
              )}
            </div>
          </div>
        )}
        {sel?.bed.tenant && (
          <BedTenant bed={sel.bed} actions={actions} onPaid={() => setSel(null)} />
        )}
      </Sheet>
    </>
  );
}

function BedTenant({ bed, actions, onPaid }: { bed: BedCell; actions: { remind: (id: string) => Promise<{ ok: boolean; link?: string; error?: string }>; pay: (p: ActionResult, f: FormData) => Promise<ActionResult> }; onPaid: () => void }) {
  const t = bed.tenant!;
  const inv = t.openInvoice;
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Avatar name={t.name} size={52} />
        <div className="min-w-0 flex-1">
          <p className="text-[18px] font-semibold">{t.name}</p>
          <p className="text-[13.5px] text-graphite">
            {inr(t.rent)}/month
            {t.moveOutDate && ` · leaving ${d(t.moveOutDate)}`}
          </p>
        </div>
        <Chip tone={bed.state === "vacant" ? "neutral" : bed.state} />
      </div>

      <div className="rounded-[14px] bg-sunken p-4">
        <p className="text-[13px] text-graphite">Balance due</p>
        <p className={cx("font-display num text-[36px] leading-tight", t.balance > 0 ? (bed.state === "overdue" ? "text-overdue" : "text-ink") : "text-paid")}>
          {t.balance > 0 ? inr(t.balance) : "All paid"}
        </p>
        {inv && <p className="text-[13px] text-graphite">Oldest unpaid bill due {d(inv.dueDate)}</p>}
      </div>

      {inv && (
        <ActionForm action={actions.pay} onDone={onPaid} className="space-y-3 rounded-[14px] border border-stone p-4">
          <p className="text-[14.5px] font-medium">Record a payment</p>
          <input type="hidden" name="tenantId" value={t.id} />
          <input type="hidden" name="invoiceId" value={inv.id} />
          <div className="grid grid-cols-2 gap-3">
            <Input name="amount" inputMode="numeric" defaultValue={inv.balance} aria-label="Amount" />
            <Select name="method" defaultValue="upi" aria-label="Method">
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank transfer</option>
            </Select>
          </div>
          <Submit variant="success" className="w-full" pendingText="Saving…">
            Mark paid
          </Submit>
        </ActionForm>
      )}

      <div className="flex flex-wrap gap-2">
        {inv && <WhatsAppButton action={() => actions.remind(inv.id)} label="Send reminder" size="md" />}
        <a href={`tel:+91${t.phone}`} className={buttonClass("secondary", "md")}>
          <Phone className="size-4" /> Call
        </a>
        <Link href={`/app/tenants/${t.id}`} className={buttonClass("ghost", "md")}>
          Profile <ArrowRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}
