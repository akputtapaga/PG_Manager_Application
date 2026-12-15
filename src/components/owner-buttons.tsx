"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { buttonClass, cx } from "./ui";
import { useToast, type ActionResult } from "./client";

/** Calls a server action that takes no form, shows a toast with its result. */
export function ActionButton({
  action,
  children,
  variant = "secondary",
  size = "sm",
  className,
  confirm,
  onResult,
}: {
  action: () => Promise<ActionResult>;
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "success";
  size?: "sm" | "md" | "lg";
  className?: string;
  confirm?: string;
  onResult?: (r: ActionResult) => void;
}) {
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <button
      type="button"
      disabled={pending}
      className={cx(buttonClass(variant, size), className)}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const r = await action();
          if (r?.ok) {
            if (r.message) toast(r.message);
            if (r.redirect) window.location.assign(r.redirect);
          } else if (r?.error) toast(r.error, "error");
          onResult?.(r);
        });
      }}
    >
      {pending && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

/** Shows a secret (like a new PIN) once, after an action. */
export function RevealAction({ action, label, prefix = "New PIN" }: { action: () => Promise<ActionResult>; label: string; prefix?: string }) {
  const [pin, setPin] = useState<string | null>(null);
  return pin ? (
    <span className="pop inline-flex h-8 items-center rounded-full bg-accent-soft px-3 text-[13px] font-semibold text-accent">
      {prefix}: {pin}
    </span>
  ) : (
    <ActionButton action={action} onResult={(r) => r?.ok && setPin(String(r.data?.pin ?? ""))}>
      {label}
    </ActionButton>
  );
}
