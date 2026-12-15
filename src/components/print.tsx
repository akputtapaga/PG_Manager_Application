"use client";

import { Download } from "lucide-react";
import { buttonClass } from "./ui";

export function PrintButton({ label = "Download PDF" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={buttonClass("secondary", "md")}>
      <Download className="size-4" /> {label}
    </button>
  );
}
