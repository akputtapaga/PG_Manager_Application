"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { Sheet } from "@/components/client";
import { buttonClass } from "@/components/ui";

export { ActionForm, Submit, WhatsAppButton } from "@/components/client";

/** Opens a sheet that holds server-rendered children (e.g. an edit form). */
export function SheetEditButton({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setOpen(true)}>
        <Pencil className="size-4" /> Edit details
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title} closeOnDone>
        {children}
      </Sheet>
    </>
  );
}
