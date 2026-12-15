"use client";

import { useOptimistic, useTransition } from "react";
import { Camera, Plus } from "lucide-react";
import { ActionForm, SheetButton, Submit, useToast, type ActionResult } from "@/components/client";
import { Input, Select, Textarea, cx } from "@/components/ui";

type Act = (p: ActionResult, f: FormData) => Promise<ActionResult>;
type Meal = "breakfast" | "lunch" | "dinner";

export function MealToggles({
  date,
  label,
  menu,
  skipped,
  action,
}: {
  date: string;
  label: string;
  menu: Record<Meal, string> | null;
  skipped: string[];
  action: (date: string, meal: Meal, skip: boolean) => Promise<ActionResult>;
}) {
  const [opt, setOpt] = useOptimistic(skipped);
  const [, start] = useTransition();
  const toast = useToast();
  return (
    <div className="p-4">
      <p className="mb-2.5 text-[13px] font-medium text-graphite">{label}</p>
      <div className="grid grid-cols-3 gap-2">
        {(["breakfast", "lunch", "dinner"] as const).map((m) => {
          const off = opt.includes(m);
          return (
            <button
              key={m}
              type="button"
              aria-pressed={!off}
              data-testid={`meal-${label}-${m}`}
              onClick={() =>
                start(async () => {
                  setOpt(off ? opt.filter((x) => x !== m) : [...opt, m]);
                  const r = await action(date, m, !off);
                  if (r?.ok && r.message) toast(r.message);
                  else if (r?.error) toast(r.error, "error");
                })
              }
              className={cx(
                "rounded-[12px] border p-2.5 text-left transition",
                off ? "border-dashed border-stone-strong bg-sunken text-faint line-through" : "border-paid/25 bg-paid-soft text-ink",
              )}
            >
              <span className="block text-[12.5px] font-semibold capitalize">{m}</span>
              <span className="mt-0.5 line-clamp-2 block text-[11.5px] text-graphite">{off ? "Skipping" : menu?.[m] || "—"}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ComplaintSheet({ action }: { action: Act }) {
  return (
    <SheetButton label="New" title="Raise a complaint" size="sm" icon={<Plus className="size-4" />}>
      {(close) => (
        <ActionForm action={action} onDone={close} className="space-y-4">
          <Select label="What's the issue?" name="category" defaultValue="Plumbing">
            {["Plumbing", "Electrical", "Wi-Fi", "Cleaning", "Food", "Appliance", "Furniture", "Security", "Other"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <Textarea label="Describe it" name="description" placeholder="Bathroom tap is leaking since morning" required />
          <label className="flex cursor-pointer items-center gap-3 rounded-[12px] border border-dashed border-stone-strong p-4 text-[14px] text-graphite">
            <Camera className="size-5" />
            <span className="flex-1">Add a photo (optional)</span>
            <input type="file" name="photo" accept="image/*" capture="environment" className="max-w-[140px] text-[12px]" />
          </label>
          <Submit className="w-full" size="lg" pendingText="Sending…">
            Send to owner
          </Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}

export function NoticeSheet({ action, min, suggested, days }: { action: Act; min: string; suggested: string; days: number }) {
  return (
    <SheetButton label="Give notice" title="Moving out?" size="sm">
      {(close) => (
        <ActionForm action={action} onDone={close} className="space-y-4">
          <p className="text-[14px] text-graphite">The notice period is {days} days. Your deposit is refunded after you move out, minus any dues.</p>
          <Input label="Your last day" type="date" name="moveOutDate" min={min} defaultValue={suggested} required />
          <Submit className="w-full" variant="danger">
            Send notice
          </Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}

export function PinSheet({ action }: { action: Act }) {
  return (
    <SheetButton label="Change PIN" title="Change your PIN" size="sm" variant="ghost">
      {(close) => (
        <ActionForm action={action} onDone={close} className="space-y-4">
          <Input label="New 4-digit PIN" name="pin" inputMode="numeric" maxLength={4} pattern="\d{4}" type="password" required />
          <Submit className="w-full">Save</Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}
