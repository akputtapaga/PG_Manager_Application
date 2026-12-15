"use client";

import { useState } from "react";
import { Smartphone } from "lucide-react";
import { ActionForm, Submit, type ActionResult } from "@/components/client";
import { Card, Input, buttonClass } from "@/components/ui";

export function PayActions({
  upi,
  qr,
  balance,
  report,
}: {
  upi: string | null;
  qr: string | null;
  balance: number;
  report: (p: ActionResult, f: FormData) => Promise<ActionResult>;
}) {
  const [showUtr, setShowUtr] = useState(false);
  return (
    <div className="mt-5 space-y-3">
      {upi && (
        <>
          <a href={upi} className={buttonClass("primary", "lg") + " w-full"}>
            <Smartphone className="size-5" /> Pay with GPay / PhonePe / Paytm
          </a>
          <Card className="flex items-center gap-4 p-4">
            <div className="size-[124px] shrink-0 rounded-[10px] bg-white p-1.5" dangerouslySetInnerHTML={{ __html: qr ?? "" }} aria-label="UPI QR code" />
            <p className="text-[13.5px] text-graphite">On a laptop? Scan this QR with any UPI app. The amount is filled in for you.</p>
          </Card>
        </>
      )}
      {!upi && <p className="rounded-[12px] bg-sunken p-4 text-[14px] text-graphite">Pay the owner in cash or by bank transfer, then they mark it paid.</p>}
      {upi && (
        <div className="pt-2">
          {showUtr ? (
            <ActionForm action={report} className="space-y-3 rounded-[14px] border border-stone p-4">
              <p className="text-[14.5px] font-medium">Tell the owner you paid</p>
              <div className="grid grid-cols-[1fr_120px] gap-3">
                <Input label="UPI reference (UTR)" name="utr" inputMode="numeric" placeholder="12-digit number" required />
                <Input label="Amount (₹)" name="amount" inputMode="numeric" defaultValue={balance} required />
              </div>
              <Submit className="w-full">Send for confirmation</Submit>
              <p className="text-[12px] text-faint">Find the UTR under the payment in your UPI app&apos;s history.</p>
            </ActionForm>
          ) : (
            <button type="button" onClick={() => setShowUtr(true)} className="w-full py-2 text-[14px] font-medium text-graphite underline underline-offset-4">
              I&apos;ve already paid
            </button>
          )}
        </div>
      )}
    </div>
  );
}
