/** ₹ with Indian lakh grouping: 125000 -> "₹1,25,000" */
export function inr(amount: number | null | undefined, opts: { sign?: boolean } = {}): string {
  const n = Math.round(Number(amount ?? 0));
  const s = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.abs(n));
  const sign = n < 0 ? "-" : opts.sign && n > 0 ? "+" : "";
  return `${sign}₹${s}`;
}

/** Compact: 125000 -> "₹1.25L", 12500 -> "₹12.5K" */
export function inrShort(amount: number): string {
  const n = Math.round(amount);
  if (Math.abs(n) >= 10000000) return `₹${trim(n / 10000000)}Cr`;
  if (Math.abs(n) >= 100000) return `₹${trim(n / 100000)}L`;
  if (Math.abs(n) >= 1000) return `₹${trim(n / 1000)}K`;
  return `₹${n}`;
}
function trim(x: number) {
  return x.toFixed(2).replace(/\.?0+$/, "");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2026-12-05" -> "5 Dec 2026" (or "5 Dec" with short) */
export function fmtDate(d: string | Date | null | undefined, opts: { short?: boolean } = {}): string {
  if (!d) return "—";
  const iso = typeof d === "string" ? d.slice(0, 10) : toISODate(d);
  const [y, m, day] = iso.split("-").map(Number);
  return opts.short ? `${day} ${MONTHS[m - 1]}` : `${day} ${MONTHS[m - 1]} ${y}`;
}

/** "2026-12" -> "December 2026" / "Dec 26" */
export function fmtPeriod(p: string, opts: { short?: boolean } = {}): string {
  const [y, m] = p.split("-").map(Number);
  return opts.short ? `${MONTHS[m - 1]} ${y}` : `${MONTHS_LONG[m - 1]} ${y}`; // "Dec 2026": "Dec 26" read like a date
}

export function monthName(p: string) {
  return MONTHS_LONG[Number(p.split("-")[1]) - 1];
}

/** Date -> "YYYY-MM-DD" in India time. */
export function toISODate(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  return parts; // en-CA gives YYYY-MM-DD
}

export function todayIST(): string {
  return process.env.FAKE_TODAY || toISODate(new Date());
}

export function maskPhone(p: string) {
  const d = p.replace(/\D/g, "");
  if (d.length < 6) return p;
  return `${d.slice(-10, -8)}••• ••${d.slice(-3)}`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export function timeAgo(d: Date | string): string {
  const t = typeof d === "string" ? new Date(d).getTime() : d.getTime();
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return fmtDate(new Date(t));
}

/** Normalise an Indian mobile number to 10 digits. */
export function normPhone(p: string): string {
  const d = p.replace(/\D/g, "");
  return d.length > 10 ? d.slice(-10) : d;
}

export function methodLabel(m: string) {
  return ({ upi: "UPI", cash: "Cash", bank: "Bank" } as Record<string, string>)[m] ?? m;
}
export function kindLabel(k: string) {
  return ({ rent: "Rent", deposit: "Deposit", refund: "Refund" } as Record<string, string>)[k] ?? k;
}
