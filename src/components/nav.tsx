"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutGrid,
  BedDouble,
  IndianRupee,
  Users,
  MessageSquareWarning,
  UtensilsCrossed,
  Zap,
  Receipt,
  BarChart3,
  Inbox,
  Settings,
  MoreHorizontal,
  LogOut,
  Moon,
} from "lucide-react";
import { cx } from "./ui";
import { Logo } from "./brand";
import { Sheet, ThemeToggle } from "./client";

const main = [
  { href: "/app", label: "Home", icon: LayoutGrid },
  { href: "/app/beds", label: "Beds", icon: BedDouble },
  { href: "/app/rent", label: "Rent", icon: IndianRupee },
  { href: "/app/tenants", label: "Tenants", icon: Users },
];
const more = [
  { href: "/app/complaints", label: "Complaints", icon: MessageSquareWarning, badge: "complaints" as const },
  { href: "/app/food", label: "Food", icon: UtensilsCrossed },
  { href: "/app/electricity", label: "Electricity", icon: Zap },
  { href: "/app/expenses", label: "Expenses", icon: Receipt },
  { href: "/app/reports", label: "Reports", icon: BarChart3 },
  { href: "/app/leads", label: "Enquiries", icon: Inbox, badge: "leads" as const },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

function isActive(path: string, href: string) {
  return href === "/app" ? path === "/app" : path.startsWith(href);
}

export function OwnerNav({
  orgName,
  userName,
  role,
  badges,
  logout,
}: {
  orgName: string;
  userName: string;
  role: string;
  badges: { complaints: number; leads: number; rent: number };
  logout: () => Promise<void>;
}) {
  const path = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const item = (it: { href: string; label: string; icon: typeof LayoutGrid; badge?: "complaints" | "leads" }, compact = false) => {
    const active = isActive(path, it.href);
    const count = it.badge ? badges[it.badge] : it.href === "/app/rent" ? badges.rent : 0;
    return (
      <Link
        key={it.href}
        href={it.href}
        onClick={() => setMoreOpen(false)}
        className={cx(
          "group flex items-center gap-3 rounded-full px-3.5 py-2.5 text-[14.5px] transition-colors",
          active ? "bg-ink text-canvas" : "text-graphite hover:bg-sunken hover:text-ink",
          compact && "rounded-[12px]",
        )}
      >
        <it.icon className="size-[18px]" strokeWidth={1.75} />
        <span className="flex-1">{it.label}</span>
        {count > 0 && (
          <span className={cx("num rounded-full px-1.5 text-[11.5px] font-semibold", active ? "bg-canvas/20" : "bg-accent text-accent-ink")}>{count}</span>
        )}
      </Link>
    );
  };
  return (
    <>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col border-r border-stone bg-canvas px-4 py-6 lg:flex">
        <div className="px-2">
          <Logo />
          <p className="mt-3 truncate text-[13px] text-graphite">{orgName}</p>
        </div>
        <nav className="mt-6 flex flex-1 flex-col gap-0.5 overflow-y-auto">
          {main.map((m) => item(m))}
          <div className="my-3 h-px bg-stone" />
          {more.map((m) => item(m))}
        </nav>
        <div className="mt-4 border-t border-stone pt-4">
          <p className="px-2 text-[13.5px] font-medium">{userName}</p>
          <p className="px-2 text-[12px] capitalize text-faint">{role}</p>
          <div className="mt-2 flex gap-1">
            <ThemeToggle className="flex-1 rounded-full px-2 py-1.5 text-left text-[13px] text-graphite hover:bg-sunken" />
            <form action={logout}>
              <button className="rounded-full px-3 py-1.5 text-[13px] text-graphite hover:bg-sunken">Sign out</button>
            </form>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-stone bg-canvas/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo size={26} />
        <span className="max-w-[45%] truncate text-[12.5px] text-graphite">{orgName}</span>
      </header>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-stone bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="grid grid-cols-5">
          {main.map((m) => {
            const active = isActive(path, m.href);
            const count = m.href === "/app/rent" ? badges.rent : 0;
            return (
              <Link key={m.href} href={m.href} className={cx("relative flex flex-col items-center gap-1 py-2.5 text-[11px]", active ? "text-ink" : "text-faint")}>
                <m.icon className="size-[22px]" strokeWidth={active ? 2 : 1.6} />
                {m.label}
                {count > 0 && <span className="num absolute top-1.5 left-[58%] rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-ink">{count}</span>}
                {active && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-accent" />}
              </Link>
            );
          })}
          <button onClick={() => setMoreOpen(true)} className="flex flex-col items-center gap-1 py-2.5 text-[11px] text-faint">
            <MoreHorizontal className="size-[22px]" strokeWidth={1.6} />
            More
          </button>
        </div>
      </nav>
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <div className="grid grid-cols-1 gap-1">{more.map((m) => item(m, true))}</div>
        <div className="mt-4 flex items-center justify-between border-t border-stone pt-4 text-[14px]">
          <span className="flex items-center gap-2 text-graphite">
            <Moon className="size-4" />
            <ThemeToggle />
          </span>
          <form action={logout}>
            <button className="flex items-center gap-2 text-graphite">
              <LogOut className="size-4" /> Sign out
            </button>
          </form>
        </div>
      </Sheet>
    </>
  );
}
