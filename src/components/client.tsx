"use client";

import { createContext, startTransition, useActionState, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { CheckCircle2, X, Loader2, AlertCircle } from "lucide-react";
import { buttonClass, cx } from "./ui";

/* ---------------- Toasts ---------------- */
type Toast = { id: number; text: string; tone: "ok" | "error" };
const ToastCtx = createContext<(t: string, tone?: "ok" | "error") => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, text, tone }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 3800);
  }, []);
  return (
    <ToastCtx value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[80] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite">
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className="rise pointer-events-auto flex max-w-md items-center gap-2.5 rounded-full bg-ink px-4 py-2.5 text-[14px] text-canvas shadow-float"
          >
            {t.tone === "ok" ? <CheckCircle2 className="size-4 text-paid-soft" /> : <AlertCircle className="size-4 text-overdue-soft" />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx>
  );
}

/* ---------------- Forms wired to server actions ---------------- */
export type ActionResult = { ok: boolean; message?: string; error?: string; redirect?: string; data?: Record<string, unknown> } | null;

/** Whether the surrounding ActionForm is waiting for the server (null outside one). */
const PendingContext = createContext<boolean | null>(null);

export function ActionForm({
  action,
  children,
  className,
  onDone,
  resetOnSuccess,
}: {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  children: ReactNode;
  className?: string;
  onDone?: (r: ActionResult) => void;
  resetOnSuccess?: boolean;
}) {
  const toast = useToast();
  const ref = useRef<HTMLFormElement>(null);
  const opts = useRef({ onDone, resetOnSuccess });
  useEffect(() => {
    opts.current = { onDone, resetOnSuccess };
  }, [onDone, resetOnSuccess]);
  // Results are handled when the action resolves, not in an effect: a successful action often
  // re-renders the page so that this very form disappears (e.g. "Record notice" -> "Withdraw notice").
  const wrapped = useCallback(
    async (prev: ActionResult, fd: FormData) => {
      const r = await action(prev, fd);
      if (r?.ok) {
        if (r.message) toast(r.message);
        if (opts.current.resetOnSuccess) ref.current?.reset();
        opts.current.onDone?.(r);
        // Lets a surrounding sheet that holds server-rendered forms close itself (see Sheet closeOnDone).
        ref.current?.dispatchEvent(new CustomEvent("action-done", { bubbles: true }));
        if (r.redirect) window.location.assign(r.redirect);
      } else if (r?.error) {
        toast(r.error, "error");
      }
      return r;
    },
    [action, toast],
  );
  const [state, formAction, pending] = useActionState(wrapped, null);
  // Submitted through onSubmit (not the form's action prop) so React does not clear what the person
  // typed when the server says something is wrong, e.g. a wrong setup code or a missing field.
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(fd));
      }}
    >
      <PendingContext.Provider value={pending}>{children}</PendingContext.Provider>
      {state && !state.ok && state.error && (
        <p role="alert" className="mt-3 flex items-center gap-2 text-[13px] text-overdue">
          <AlertCircle className="size-4" /> {state.error}
        </p>
      )}
    </form>
  );
}

export function Submit({
  children,
  variant = "primary",
  size = "md",
  className,
  pendingText,
}: {
  children: ReactNode;
  variant?: "primary" | "secondary" | "danger" | "success" | "ghost";
  size?: "sm" | "md" | "lg";
  className?: string;
  pendingText?: string;
}) {
  const inForm = useContext(PendingContext);
  const status = useFormStatus();
  const pending = inForm ?? status.pending;
  return (
    <button type="submit" disabled={pending} className={cx(buttonClass(variant, size), className)}>
      {pending && <Loader2 className="size-4 animate-spin" />}
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

/* ---------------- Sheet (bottom sheet on mobile, side panel on desktop) ---------------- */
export function Sheet({
  open,
  onClose,
  title,
  children,
  wide,
  closeOnDone,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  wide?: boolean;
  /** Close when a form inside it saves successfully (for sheets wrapping server-rendered forms). */
  closeOnDone?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = panel.current;
    if (!open || !closeOnDone || !el) return;
    const done = () => onClose();
    el.addEventListener("action-done", done);
    return () => el.removeEventListener("action-done", done);
  }, [open, closeOnDone, onClose]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
      <button aria-label="Close" className="absolute inset-0 bg-[#15130f]/35 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={panel}
        className={cx(
          "rise absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-[22px] bg-paper p-5 shadow-float md:inset-y-3 md:right-3 md:left-auto md:max-h-none md:rounded-[18px] md:p-6",
          wide ? "md:w-[560px]" : "md:w-[440px]",
        )}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-stone-strong md:hidden" />
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="font-display text-[26px] leading-tight">{title}</h2>
          <button onClick={onClose} className="-mr-1 rounded-full p-1.5 text-graphite hover:bg-sunken" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** A button that opens a sheet holding any content. */
export function SheetButton({
  label,
  title,
  children,
  variant = "secondary",
  size = "md",
  className,
  icon,
  wide,
}: {
  label: ReactNode;
  title: string;
  children: (close: () => void) => ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "success";
  size?: "sm" | "md" | "lg";
  className?: string;
  icon?: ReactNode;
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cx(buttonClass(variant, size), className)}>
        {icon}
        {label}
      </button>
      <Sheet open={open} onClose={close} title={title} wide={wide}>
        {children(close)}
      </Sheet>
    </>
  );
}

/* ---------------- Count-up number (for the hero stat) ---------------- */
export function CountUp({ value, format = "inr" }: { value: number; format?: "inr" | "int" | "pct" }) {
  const [n, setN] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 900);
      const e = 1 - Math.pow(1 - p, 3);
      setN(Math.round(a + (value - a) * e));
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  const s = new Intl.NumberFormat("en-IN").format(n);
  return <span className="num">{format === "inr" ? `₹${s}` : format === "pct" ? `${n}%` : s}</span>;
}

/* ---------------- WhatsApp send button (logs + opens wa.me with the message typed in) ---------------- */
export function WhatsAppButton({
  action,
  label = "WhatsApp",
  size = "sm",
  variant = "secondary",
  className,
}: {
  action: () => Promise<{ ok: boolean; link?: string; error?: string }>;
  label?: string;
  size?: "sm" | "md";
  variant?: "primary" | "secondary" | "success";
  className?: string;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={cx(buttonClass(variant, size), className)}
      onClick={async () => {
        setBusy(true);
        // Open the window synchronously so mobile browsers don't block it.
        const w = window.open("", "_blank");
        try {
          const r = await action();
          if (!r.ok) {
            w?.close();
            toast(r.error ?? "Could not send", "error");
          } else if (r.link) {
            if (w) w.location.href = r.link;
            else window.location.href = r.link;
            toast("Opening WhatsApp…");
          }
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : <WhatsAppIcon className="size-4" />}
      {label}
    </button>
  );
}

export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 2.2a9.8 9.8 0 0 0-8.4 14.9L2.2 21.8l4.8-1.3A9.8 9.8 0 1 0 12 2.2Zm0 17.8a8 8 0 0 1-4.1-1.1l-.3-.2-2.8.8.8-2.8-.2-.3A8 8 0 1 1 12 20Zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8.9c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11.2 11.2 0 0 0 4.3 3.8c1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.2.2-.6.2-1.1.1-1.2l-.5-.5Z" />
    </svg>
  );
}

/* ---------------- Theme toggle ---------------- */
function subscribeTheme(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => mo.disconnect();
}

export function ThemeToggle({ className }: { className?: string }) {
  const dark = useSyncExternalStore(
    subscribeTheme,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        const next = !dark;
        document.documentElement.classList.toggle("dark", next);
        try {
          localStorage.setItem("theme", next ? "dark" : "light");
        } catch {}
      }}
    >
      {dark ? "Light mode" : "Dark mode"}
    </button>
  );
}

export function CopyButton({ text, label = "Copy link", className }: { text: string; label?: string; className?: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      className={className ?? buttonClass("secondary", "sm")}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast("Copied");
        } catch {
          toast("Could not copy", "error");
        }
      }}
    >
      {label}
    </button>
  );
}
