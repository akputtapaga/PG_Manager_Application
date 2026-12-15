"use client";

import { useState } from "react";
import { FileUp } from "lucide-react";
import { ActionForm, Submit, type ActionResult } from "@/components/client";

export function ImportForm({ action }: { action: (p: ActionResult, f: FormData) => Promise<ActionResult> }) {
  const [skipped, setSkipped] = useState<string[]>([]);
  return (
    <ActionForm action={action} onDone={(r) => setSkipped((r?.data?.errors as string[]) ?? [])} className="space-y-4">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-[14px] border border-dashed border-stone-strong p-8 text-center hover:bg-sunken">
        <FileUp className="size-7 text-graphite" />
        <span className="text-[14.5px] font-medium">Choose CSV file</span>
        <input type="file" name="file" accept=".csv,text/csv" required className="text-[13px]" data-testid="import-file" />
      </label>
      <Submit size="lg" className="w-full" pendingText="Importing…">
        Import tenants
      </Submit>
      {skipped.length > 0 && (
        <div className="rounded-[12px] bg-due-soft p-3 text-[13px] text-due">
          <p className="font-medium">Skipped rows</p>
          <ul className="mt-1 list-disc pl-5">
            {skipped.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
    </ActionForm>
  );
}
