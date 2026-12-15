import { requireOwner } from "@/lib/auth";
import { getVacantBeds } from "@/lib/queries";
import { todayIST } from "@/lib/format";
import { Card, Empty, LinkButton, PageHeader } from "@/components/ui";
import { addTenant, createInvite } from "@/app/actions/owner";
import { NewTenantForm, InviteBox } from "./form";

export const metadata = { title: "Add tenant" };

export default async function NewTenant({ searchParams }: { searchParams: Promise<{ bed?: string }> }) {
  const { org, db } = await requireOwner();
  const beds = await getVacantBeds(db, org.id);
  const sp = await searchParams;
  if (!beds.length)
    return (
      <>
        <PageHeader title="Add tenant" />
        <Empty title="No vacant beds" body="All beds are taken. Add a room in Settings, or move someone out first." action={<LinkButton href="/app/settings/properties">Rooms & beds</LinkButton>} />
      </>
    );
  return (
    <>
      <PageHeader title="Add tenant" sub="Fill it in yourself, or send a link so the tenant checks in on their phone." />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5 md:p-6">
          <NewTenantForm action={addTenant} beds={beds} defaultBed={sp.bed} today={todayIST()} />
        </Card>
        <div>
          <InviteBox action={createInvite} beds={beds} defaultBed={sp.bed} today={todayIST()} pg={org.name} />
        </div>
      </div>
    </>
  );
}
