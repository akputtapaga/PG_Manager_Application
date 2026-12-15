import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { Coffee, Moon, Sun } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { schema } from "@/db";
import { getProperties } from "@/lib/queries";
import { fmtDate, todayIST } from "@/lib/format";
import { Card, PageHeader, SectionTitle, cx } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { saveMenu } from "@/app/actions/owner";

export const metadata = { title: "Food" };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Monday = 0 ... Sunday = 6, for an ISO date. */
function dayIndex(iso: string) {
  return (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;
}

export default async function Food({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { org, db } = await requireOwner();
  const props = await getProperties(db, org.id);
  const sp = await searchParams;
  const prop = props.find((p) => p.id === sp.p) ?? props[0];
  if (!prop) return <PageHeader title="Food" sub="Add a property first." />;
  const today = todayIST();
  const menu = await db.select().from(schema.menus).where(eq(schema.menus.propertyId, prop.id)).orderBy(asc(schema.menus.day));
  const eaters = await db
    .select()
    .from(schema.tenants)
    .where(and(eq(schema.tenants.propertyId, prop.id), inArray(schema.tenants.status, ["active", "notice"]), eq(schema.tenants.foodOpted, true)));
  const optOuts = eaters.length
    ? await db
        .select()
        .from(schema.mealOptOuts)
        .where(and(eq(schema.mealOptOuts.onDate, today), inArray(schema.mealOptOuts.tenantId, eaters.map((e) => e.id))))
    : [];
  const count = (meal: string) => eaters.length - optOuts.filter((o) => o.meal === meal).length;
  const todayMenu = menu.find((m) => m.day === dayIndex(today));
  const meals = [
    ["breakfast", "Breakfast", Coffee],
    ["lunch", "Lunch", Sun],
    ["dinner", "Dinner", Moon],
  ] as const;

  return (
    <>
      <PageHeader title="Food" sub={`${prop.name} · today is ${DAYS[dayIndex(today)]}, ${fmtDate(today, { short: true })}`} />
      {props.length > 1 && (
        <div className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-sunken p-1">
          {props.map((p) => (
            <Link key={p.id} href={`/app/food?p=${p.id}`} className={cx("rounded-full px-4 py-2 text-[14px] whitespace-nowrap", p.id === prop.id ? "bg-paper font-medium shadow-subtle" : "text-graphite")}>
              {p.name}
            </Link>
          ))}
        </div>
      )}
      <SectionTitle>Cook for today</SectionTitle>
      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        {meals.map(([k, label, Icon]) => (
          <Card key={k} className="p-5">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-[14px] text-graphite">
                <Icon className="size-4" /> {label}
              </p>
              {optOuts.filter((o) => o.meal === k).length > 0 && (
                <span className="text-[12.5px] text-graphite">{optOuts.filter((o) => o.meal === k).length} skipping</span>
              )}
            </div>
            <p className="font-display num mt-2 text-[44px] leading-none" data-testid={`count-${k}`}>
              {count(k)}
              <span className="ml-1.5 text-[15px] font-normal text-graphite">plates</span>
            </p>
            <p className="mt-2 text-[13.5px] text-graphite">{todayMenu?.[k] || "Menu not set"}</p>
          </Card>
        ))}
      </div>

      <SectionTitle>Weekly menu · tenants see this in their app</SectionTitle>
      <Card className="p-4 md:p-5">
        <ActionForm action={saveMenu} className="space-y-4">
          <input type="hidden" name="propertyId" value={prop.id} />
          <div className="hidden grid-cols-[110px_1fr_1fr_1fr] gap-3 px-1 text-[12px] font-medium uppercase tracking-[0.06em] text-graphite md:grid">
            <span>Day</span>
            <span>Breakfast</span>
            <span>Lunch</span>
            <span>Dinner</span>
          </div>
          {DAYS.map((d, i) => {
            const m = menu.find((x) => x.day === i);
            return (
              <div key={d} className={cx("grid gap-2 rounded-[12px] md:grid-cols-[110px_1fr_1fr_1fr] md:items-center md:gap-3", i === dayIndex(today) && "md:bg-sunken/70 md:p-1.5")}>
                <p className="text-[14px] font-medium">{d}</p>
                {(["b", "l", "d"] as const).map((k) => (
                  <input
                    key={k}
                    name={`${k}${i}`}
                    defaultValue={m ? (k === "b" ? m.breakfast : k === "l" ? m.lunch : m.dinner) : ""}
                    aria-label={`${d} ${k === "b" ? "breakfast" : k === "l" ? "lunch" : "dinner"}`}
                    className="h-10 w-full rounded-[10px] border border-stone-strong bg-paper px-3 text-[14px] outline-none focus:border-accent focus:ring-4 focus:ring-accent/15"
                  />
                ))}
              </div>
            );
          })}
          <Submit>Save menu</Submit>
        </ActionForm>
      </Card>
    </>
  );
}
