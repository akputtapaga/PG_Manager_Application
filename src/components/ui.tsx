import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { initials } from "@/lib/format";

export { clsx as cx };

type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "success";
const btn: Record<BtnVariant, string> = {
  primary: "bg-accent text-accent-ink hover:brightness-110 shadow-[0_1px_0_rgba(255,255,255,.2)_inset]",
  secondary: "bg-paper text-ink border border-stone-strong hover:bg-sunken",
  ghost: "text-ink hover:bg-sunken",
  danger: "bg-paper text-overdue border border-stone-strong hover:bg-overdue-soft",
  success: "bg-paid text-paper hover:brightness-110",
};
export function buttonClass(variant: BtnVariant = "secondary", size: "sm" | "md" | "lg" = "md") {
  return clsx(
    "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-[background,filter,transform] active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap",
    size === "sm" && "h-8 px-3 text-[13px]",
    size === "md" && "h-10 px-4 text-sm",
    size === "lg" && "h-12 px-6 text-[15px]",
    btn[variant],
  );
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...p
}: ComponentProps<"button"> & { variant?: BtnVariant; size?: "sm" | "md" | "lg" }) {
  return <button {...p} className={clsx(buttonClass(variant, size), className)} />;
}

export function LinkButton({
  variant = "secondary",
  size = "md",
  className,
  ...p
}: ComponentProps<typeof Link> & { variant?: BtnVariant; size?: "sm" | "md" | "lg" }) {
  return <Link {...p} className={clsx(buttonClass(variant, size), className)} />;
}

export function Card({ className, ...p }: ComponentProps<"div">) {
  return <div {...p} className={clsx("card", className)} />;
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[34px] leading-[1.05] md:text-[40px]">{title}</h1>
        {sub && <p className="mt-1.5 text-[15px] text-graphite">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-graphite">{children}</h2>
      {action}
    </div>
  );
}

const chip = {
  paid: "bg-paid-soft text-paid",
  due: "bg-due-soft text-due",
  overdue: "bg-overdue-soft text-overdue",
  partial: "bg-due-soft text-due",
  unpaid: "bg-due-soft text-due",
  vacant: "bg-sunken text-graphite",
  notice: "bg-sunken text-notice",
  onboarding: "bg-accent-soft text-accent",
  verifying: "bg-accent-soft text-accent",
  neutral: "bg-sunken text-graphite",
  open: "bg-overdue-soft text-overdue",
  in_progress: "bg-due-soft text-due",
  resolved: "bg-paid-soft text-paid",
  active: "bg-paid-soft text-paid",
  exited: "bg-sunken text-graphite",
  new: "bg-accent-soft text-accent",
  contacted: "bg-due-soft text-due",
  visited: "bg-due-soft text-due",
  converted: "bg-paid-soft text-paid",
  lost: "bg-sunken text-graphite",
  confirmed: "bg-paid-soft text-paid",
  rejected: "bg-overdue-soft text-overdue",
  void: "bg-sunken text-graphite",
} as const;
export type ChipTone = keyof typeof chip;

const labels: Partial<Record<ChipTone, string>> = {
  in_progress: "In progress",
  onboarding: "Check-in pending",
  verifying: "Verify UPI",
};
export function Chip({ tone, children, className }: { tone: ChipTone; children?: ReactNode; className?: string }) {
  return (
    <span
      className={clsx(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium whitespace-nowrap",
        chip[tone],
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {children ?? labels[tone] ?? tone[0]!.toUpperCase() + tone.slice(1)}
    </span>
  );
}

export function Avatar({ name, size = 36, tone }: { name: string; size?: number; tone?: string }) {
  // Warm, muted avatar tints derived from the name.
  const tints = ["#e9dccb", "#d9e4dc", "#dfdcef", "#efd9d4", "#d8e2ea", "#ece3c8"];
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-[#3a342d]"
      style={{ width: size, height: size, fontSize: size * 0.36, background: tone ?? tints[h % tints.length] }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <span className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px] font-medium text-ink">
      {children}
      {hint && <span className="text-[12px] font-normal text-faint">{hint}</span>}
    </span>
  );
}

const inputCls =
  "w-full rounded-[10px] border border-stone-strong bg-paper px-3.5 text-[15px] text-ink placeholder:text-faint outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/15";

export function Input({ label, hint, className, ...p }: ComponentProps<"input"> & { label?: string; hint?: ReactNode }) {
  const el = <input {...p} className={clsx(inputCls, "h-11", className)} />;
  return label ? (
    <label className="block">
      <Label hint={hint}>{label}</Label>
      {el}
    </label>
  ) : (
    el
  );
}

export function Textarea({ label, className, ...p }: ComponentProps<"textarea"> & { label?: string }) {
  const el = <textarea {...p} className={clsx(inputCls, "min-h-24 py-2.5", className)} />;
  return label ? (
    <label className="block">
      <Label>{label}</Label>
      {el}
    </label>
  ) : (
    el
  );
}

export function Select({ label, className, children, ...p }: ComponentProps<"select"> & { label?: string }) {
  const el = (
    <select {...p} className={clsx(inputCls, "h-11 appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9", className)}
      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236f6b66' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}>
      {children}
    </select>
  );
  return label ? (
    <label className="block">
      <Label>{label}</Label>
      {el}
    </label>
  ) : (
    el
  );
}

export function Empty({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-stone-strong px-6 py-12 text-center">
      {icon && <div className="mb-3 text-faint">{icon}</div>}
      <p className="font-display text-xl">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-graphite">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "overdue" | "paid" | "due" }) {
  return (
    <div className="card p-4 md:p-5">
      <p className="text-[13px] text-graphite">{label}</p>
      <p
        className={clsx(
          "num mt-1 text-[26px] font-semibold tracking-[-0.02em]",
          tone === "overdue" && "text-overdue",
          tone === "paid" && "text-paid",
          tone === "due" && "text-due",
        )}
      >
        {value}
      </p>
      {sub && <p className="mt-0.5 text-[12.5px] text-graphite">{sub}</p>}
    </div>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={clsx("h-2 overflow-hidden rounded-full bg-sunken", className)}>
      <div className="h-full rounded-full bg-paid transition-[width] duration-700" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-[14px] [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-[12px] [&_th]:font-medium [&_th]:uppercase [&_th]:tracking-[0.06em] [&_th]:text-graphite [&_thead]:border-b [&_thead]:border-stone [&_tbody_tr]:border-b [&_tbody_tr]:border-stone [&_tbody_tr:last-child]:border-0 [&_tbody_tr:hover]:bg-sunken/60">
        {children}
      </table>
    </div>
  );
}
