"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { Sheet } from "@/components/client";
import { buttonClass, cx } from "@/components/ui";

export function SheetForm({ label, title, children, small, tile }: { label: string; title: string; children: React.ReactNode; small?: boolean; tile?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={tile ? "grid min-h-[104px] place-items-center rounded-[14px] border border-dashed border-stone-strong text-[14px] text-graphite hover:bg-paper hover:text-ink" : buttonClass(small ? "ghost" : "primary", small ? "sm" : "md")}
      >
        {label}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title} closeOnDone>
        {children}
      </Sheet>
    </>
  );
}

export function EditRoomButton({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cx("-mt-1 -mr-1 rounded-full p-1.5 text-faint hover:bg-sunken hover:text-ink")} aria-label={`Edit ${title}`}>
        <Pencil className="size-3.5" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title} closeOnDone>
        {children}
      </Sheet>
    </>
  );
}
