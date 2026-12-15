import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { getBedMap, getProperties } from "@/lib/queries";
import { generateInvoices, refreshLateFees } from "@/lib/rent";
import { periodOf } from "@/lib/billing";
import { todayIST } from "@/lib/format";
import { BedMap } from "@/components/bed-map";
import { Empty, LinkButton, PageHeader, cx } from "@/components/ui";
import { createInvite, recordPaymentAction, sendReminder } from "@/app/actions/owner";
import { BedDouble } from "lucide-react";

export const metadata = { title: "Beds" };

export default async function Beds({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { org, db } = await requireOwner();
  const props = await getProperties(db, org.id);
  if (!props.length)
    return (
      <>
        <PageHeader title="Beds" />
        <Empty
          icon={<BedDouble className="size-8" />}
          title="Add your first property"
          body="Create floors, rooms and beds in one step."
          action={<LinkButton href="/app/settings/properties" variant="primary">Add property</LinkButton>}
        />
      </>
    );
  const sp = await searchParams;
  const prop = props.find((p) => p.id === sp.p) ?? props[0]!;
  const today = todayIST();
  await generateInvoices(db, org, periodOf(today));
  await refreshLateFees(db, org, today);
  const rooms = await getBedMap(db, org.id, prop.id, periodOf(today), today);
  const total = rooms.reduce((a, r) => a + r.beds.length, 0);
  const vacant = rooms.reduce((a, r) => a + r.beds.filter((b) => b.state === "vacant").length, 0);

  return (
    <>
      <PageHeader
        title="Beds"
        sub={`${prop.name} · ${total - vacant} of ${total} occupied`}
        actions={<LinkButton href="/app/settings/properties">Rooms & beds</LinkButton>}
      />
      {props.length > 1 && (
        <div className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-sunken p-1">
          {props.map((p) => (
            <Link
              key={p.id}
              href={`/app/beds?p=${p.id}`}
              className={cx(
                "rounded-full px-4 py-2 text-[14px] whitespace-nowrap transition",
                p.id === prop.id ? "bg-paper font-medium shadow-subtle" : "text-graphite hover:text-ink",
              )}
            >
              {p.name}
            </Link>
          ))}
        </div>
      )}
      <BedMap rooms={rooms} actions={{ remind: sendReminder, pay: recordPaymentAction, invite: createInvite }} />
    </>
  );
}
