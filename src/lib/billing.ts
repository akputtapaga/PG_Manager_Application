/**
 * Pure billing rules (no database). Unit-tested in tests/billing.test.ts.
 * All money is in whole rupees. Dates are "YYYY-MM-DD" strings, periods are "YYYY-MM".
 */
import type { InvoiceLine } from "@/db/schema";

export function daysInMonth(period: string): number {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function periodOf(date: string): string {
  return date.slice(0, 7);
}

export function addMonths(period: string, n: number): string {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function periodStart(period: string) {
  return `${period}-01`;
}
export function periodEnd(period: string) {
  return `${period}-${String(daysInMonth(period)).padStart(2, "0")}`;
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`);
  return Math.round(ms / 86400000);
}

export function addDays(date: string, n: number): string {
  const d = new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000);
  return d.toISOString().slice(0, 10);
}

/** Number of days the tenant stays inside the period (inclusive of both ends). */
export function daysStayed(period: string, moveIn: string, moveOut?: string | null): number {
  const start = moveIn > periodStart(period) ? moveIn : periodStart(period);
  const endLimit = periodEnd(period);
  const end = moveOut && moveOut < endLimit ? moveOut : endLimit;
  if (end < start) return 0;
  return daysBetween(start, end) + 1;
}

/** Rent for a period, prorated for a mid-month move-in or move-out. */
export function proratedRent(rent: number, period: string, moveIn: string, moveOut?: string | null) {
  const stayed = daysStayed(period, moveIn, moveOut);
  const total = daysInMonth(period);
  if (stayed >= total) return { amount: rent, stayed, total, prorated: false };
  return { amount: Math.round((rent * stayed) / total), stayed, total, prorated: stayed > 0 };
}

export function dueDateFor(period: string, dueDay: number): string {
  const day = Math.min(Math.max(1, dueDay), daysInMonth(period));
  return `${period}-${String(day).padStart(2, "0")}`;
}

/**
 * Late fee: charged per day after the due date + grace days, capped.
 * Paid in full -> no fee change (the caller stops recalculating).
 */
export function lateFee(
  dueDate: string,
  today: string,
  rules: { perDay: number; graceDays: number; cap: number },
): number {
  const late = daysBetween(dueDate, today) - rules.graceDays;
  if (late <= 0 || rules.perDay <= 0) return 0;
  return Math.min(rules.cap > 0 ? rules.cap : Infinity, late * rules.perDay);
}

/**
 * Split a room's electricity bill between the tenants who lived there in that month,
 * weighted by days stayed. Remainder rupees go to the longest stayers so the sum is exact.
 */
export function splitElectricity(
  units: number,
  ratePaise: number,
  stays: { tenantId: string; days: number }[],
): { total: number; shares: { tenantId: string; amount: number }[] } {
  const total = Math.round((units * ratePaise) / 100);
  const people = stays.filter((s) => s.days > 0);
  const dayTotal = people.reduce((a, s) => a + s.days, 0);
  if (!people.length || dayTotal === 0 || total <= 0) return { total, shares: [] };
  const raw = people.map((s) => ({ tenantId: s.tenantId, exact: (total * s.days) / dayTotal, days: s.days }));
  const shares = raw.map((r) => ({ tenantId: r.tenantId, amount: Math.floor(r.exact), days: r.days, frac: r.exact % 1 }));
  let left = total - shares.reduce((a, s) => a + s.amount, 0);
  const order = [...shares].sort((a, b) => b.frac - a.frac || b.days - a.days);
  for (const s of order) {
    if (left <= 0) break;
    s.amount += 1;
    left -= 1;
  }
  return { total, shares: shares.map(({ tenantId, amount }) => ({ tenantId, amount })) };
}

export function sumLines(lines: InvoiceLine[]) {
  return lines.reduce((a, l) => a + l.amount, 0);
}

/** Replace (or remove when 0) the line of one kind, keeping the others in order. */
export function setLine(lines: InvoiceLine[], line: InvoiceLine): InvoiceLine[] {
  const others = lines.filter((l) => l.kind !== line.kind);
  if (line.amount === 0) return others;
  const order: InvoiceLine["kind"][] = ["rent", "food", "electricity", "other", "late_fee"];
  return [...others, line].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

export function invoiceStatus(total: number, paid: number): "unpaid" | "partial" | "paid" {
  if (paid >= total) return "paid";
  if (paid > 0) return "partial";
  return "unpaid";
}

/** Settlement on exit: deposit minus deductions minus unpaid dues. Negative = tenant owes. */
export function settleDeposit(depositPaid: number, deductions: { amount: number }[], unpaidDues: number) {
  const ded = deductions.reduce((a, d) => a + Math.max(0, d.amount), 0);
  return depositPaid - ded - unpaidDues;
}

export type BedState = "vacant" | "paid" | "due" | "overdue" | "notice" | "onboarding";
