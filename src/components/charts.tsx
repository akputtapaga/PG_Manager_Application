"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (n: number) => (n >= 100000 ? `₹${(n / 100000).toFixed(1).replace(/\.0$/, "")}L` : n >= 1000 ? `₹${Math.round(n / 1000)}K` : `₹${n}`);

export function IncomeChart({ data }: { data: { period: string; income: number; expenses: number }[] }) {
  const rows = data.map((d) => ({ ...d, label: MONTHS[Number(d.period.slice(5)) - 1] }));
  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} barGap={4} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--stone)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--graphite)", fontSize: 12 }} />
          <YAxis tickFormatter={short} tickLine={false} axisLine={false} tick={{ fill: "var(--faint)", fontSize: 11 }} width={48} />
          <Tooltip
            cursor={{ fill: "var(--sunken)" }}
            contentStyle={{ background: "var(--paper)", border: "1px solid var(--stone)", borderRadius: 12, fontSize: 13, color: "var(--ink)" }}
            formatter={(v, name) => [`₹${Number(v).toLocaleString("en-IN")}`, name === "income" ? "Rent collected" : "Expenses"]}
          />
          <Bar dataKey="income" fill="var(--paid)" radius={[6, 6, 0, 0]} maxBarSize={28} />
          <Bar dataKey="expenses" fill="var(--stone-strong)" radius={[6, 6, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
