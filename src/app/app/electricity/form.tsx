"use client";

import { useState } from "react";
import { Zap } from "lucide-react";
import { ActionForm, Submit, type ActionResult } from "@/components/client";
import { Card, Empty } from "@/components/ui";

type Room = { id: string; name: string; prop: string; previous: number | null; current: number | null };

export function ReadingsForm({
  action,
  period,
  ratePaise,
  rooms,
}: {
  action: (p: ActionResult, f: FormData) => Promise<ActionResult>;
  period: string;
  ratePaise: number;
  rooms: Room[];
}) {
  const [vals, setVals] = useState(() =>
    Object.fromEntries(rooms.map((r) => [r.id, { prev: r.previous?.toString() ?? "", cur: r.current?.toString() ?? "" }])),
  );
  if (!rooms.length) return <Empty icon={<Zap className="size-8" />} title="No rooms yet" body="Add rooms in Settings first." />;
  const rows = rooms.map((r) => {
    const v = vals[r.id]!;
    const units = v.cur && v.prev ? Math.max(0, Number(v.cur) - Number(v.prev)) : 0;
    const bad = v.cur !== "" && v.prev !== "" && Number(v.cur) < Number(v.prev);
    return { r, v, units, bad };
  });
  const totalUnits = rows.reduce((a, x) => a + x.units, 0);
  const rate = ratePaise / 100;
  return (
    <ActionForm action={action}>
      <input type="hidden" name="period" value={period} />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-[14px]">
          <thead className="border-b border-stone text-left text-[12px] uppercase tracking-[0.06em] text-graphite">
            <tr>
              <th className="px-4 py-2.5 font-medium">Room</th>
              <th className="px-4 py-2.5 font-medium">Previous</th>
              <th className="px-4 py-2.5 font-medium">Current</th>
              <th className="px-4 py-2.5 text-right font-medium">Units</th>
              <th className="px-4 py-2.5 text-right font-medium">Bill @ ₹{rate}/unit</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ r, v, units, bad }, i) => {
              const header = i === 0 || rows[i - 1]!.r.prop !== r.prop;
              return [
                header && (
                  <tr key={`h-${r.prop}`} className="bg-sunken/60">
                    <td colSpan={5} className="px-4 py-2 text-[12.5px] font-semibold text-graphite">
                      {r.prop}
                    </td>
                  </tr>
                ),
                <tr key={r.id} className="border-b border-stone last:border-0">
                  <td className="px-4 py-2 font-medium">
                    {r.name}
                    <input type="hidden" name="roomId" value={r.id} />
                  </td>
                  <td className="px-4 py-2">
                    <input
                      name={`prev_${r.id}`}
                      inputMode="numeric"
                      value={v.prev}
                      onChange={(e) => setVals({ ...vals, [r.id]: { ...v, prev: e.target.value.replace(/\D/g, "") } })}
                      className="num h-9 w-28 rounded-[8px] border border-stone-strong bg-paper px-2.5 outline-none focus:border-accent"
                      aria-label={`Room ${r.name} previous reading`}
                    />
                  </td>
                  <td className="px-4 py-2">
                    <input
                      name={`cur_${r.id}`}
                      inputMode="numeric"
                      value={v.cur}
                      onChange={(e) => setVals({ ...vals, [r.id]: { ...v, cur: e.target.value.replace(/\D/g, "") } })}
                      className={"num h-9 w-28 rounded-[8px] border bg-paper px-2.5 outline-none focus:border-accent " + (bad ? "border-overdue" : "border-stone-strong")}
                      aria-label={`Room ${r.name} current reading`}
                    />
                  </td>
                  <td className="num px-4 py-2 text-right">{units || "—"}</td>
                  <td className="num px-4 py-2 text-right font-medium">{units ? `₹${Math.round(units * rate).toLocaleString("en-IN")}` : "—"}</td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </Card>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] text-graphite">
          <span className="num font-medium text-ink">{totalUnits.toLocaleString("en-IN")}</span> units ·{" "}
          <span className="num font-medium text-ink">₹{Math.round(totalUnits * rate).toLocaleString("en-IN")}</span> to recover
        </p>
        <Submit pendingText="Saving…">Save & add to bills</Submit>
      </div>
    </ActionForm>
  );
}
