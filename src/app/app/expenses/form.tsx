"use client";

import { Plus } from "lucide-react";
import { ActionForm, SheetButton, Submit, type ActionResult } from "@/components/client";
import { Input, Select } from "@/components/ui";

const CATS = [
  "Groceries & vegetables",
  "Cook & staff salaries",
  "Electricity (BESCOM)",
  "Water tanker",
  "Internet",
  "Maintenance & repairs",
  "Housekeeping supplies",
  "Gas cylinders",
  "Property tax",
  "Building rent / lease",
  "Other",
];

export function ExpenseSheet({ action, properties, today }: { action: (p: ActionResult, f: FormData) => Promise<ActionResult>; properties: { id: string; name: string }[]; today: string }) {
  return (
    <SheetButton label="Add expense" title="Add expense" variant="primary" icon={<Plus className="size-4" />}>
      {(close) => (
        <ActionForm action={action} onDone={close} className="space-y-4">
          <Select label="Category" name="category" defaultValue={CATS[0]}>
            {CATS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Amount (₹)" name="amount" inputMode="numeric" required autoFocus />
            <Input label="Date" name="spentOn" type="date" defaultValue={today} required />
          </div>
          {properties.length > 1 && (
            <Select label="Property" name="propertyId" defaultValue="">
              <option value="">All / shared</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          )}
          <Input label="Note" name="note" placeholder="Optional" />
          <Submit className="w-full" size="lg">
            Save
          </Submit>
        </ActionForm>
      )}
    </SheetButton>
  );
}
