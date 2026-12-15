import { and, eq, inArray, sql } from "drizzle-orm";
import { requireOwner } from "@/lib/auth";
import { schema } from "@/db";
import { OwnerNav } from "@/components/nav";
import { ToastProvider } from "@/components/client";
import { logout } from "@/app/actions/auth";
import { todayIST } from "@/lib/format";

export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const { user, org, db } = await requireOwner();
  const today = todayIST();
  const [[c], [l], [r]] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.complaints)
      .where(and(eq(schema.complaints.orgId, org.id), eq(schema.complaints.status, "open"))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.leads)
      .where(and(eq(schema.leads.orgId, org.id), eq(schema.leads.status, "new"))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.invoices)
      .where(and(eq(schema.invoices.orgId, org.id), inArray(schema.invoices.status, ["unpaid", "partial"]), sql`${schema.invoices.dueDate} < ${today}`)),
  ]);
  return (
    <ToastProvider>
      <div className="lg:flex">
        <OwnerNav
          orgName={org.name}
          userName={user.name}
          role={user.role}
          badges={{ complaints: c!.n, leads: l!.n, rent: r!.n }}
          logout={logout}
        />
        <main className="min-w-0 flex-1 px-4 pt-5 pb-28 md:px-8 lg:px-10 lg:pt-9 lg:pb-12">
          <div className="mx-auto max-w-[1180px]">{children}</div>
        </main>
      </div>
    </ToastProvider>
  );
}
