"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { ActionForm, Submit, type ActionResult } from "@/components/client";
import { Input, Select } from "@/components/ui";

export function LeadForm({ action }: { action: (p: ActionResult, f: FormData) => Promise<ActionResult> }) {
  const [sent, setSent] = useState(false);
  if (sent)
    return (
      <div className="pop mt-5 flex items-center gap-3 rounded-[14px] bg-paid-soft p-4 text-[14.5px] text-paid">
        <CheckCircle2 className="size-5" /> Thanks! We&apos;ll call you shortly.
      </div>
    );
  return (
    <ActionForm action={action} onDone={() => setSent(true)} className="mt-5 space-y-3">
      <Input label="Your name" name="name" required autoComplete="name" />
      <Input label="Mobile number" name="phone" inputMode="tel" required autoComplete="tel" />
      <div className="grid grid-cols-2 gap-3">
        <Select label="Room" name="sharing" defaultValue="2">
          <option value="1">Single</option>
          <option value="2">Double</option>
          <option value="3">Triple</option>
          <option value="0">Not sure</option>
        </Select>
        <Input label="Move-in" name="moveIn" type="date" />
      </div>
      <Input label="Anything else?" name="message" placeholder="Veg food, near office…" />
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <Submit size="lg" className="w-full">
        Request a call back
      </Submit>
    </ActionForm>
  );
}
