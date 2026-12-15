import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { Megaphone, Wrench } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { schema } from "@/db";
import { getProperties } from "@/lib/queries";
import { timeAgo } from "@/lib/format";
import { Avatar, Card, Chip, Empty, PageHeader, SectionTitle, cx } from "@/components/ui";
import { ActionButton } from "@/components/owner-buttons";
import { AnnouncementSheetButton } from "@/components/forms";
import { postAnnouncement, setComplaintStatus } from "@/app/actions/owner";

export const metadata = { title: "Complaints" };

const tabs = [
  ["active", "Open"],
  ["resolved", "Resolved"],
] as const;

export default async function Complaints({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { org, db } = await requireOwner();
  const tab = (await searchParams).tab === "resolved" ? "resolved" : "active";
  const rows = await db
    .select({ c: schema.complaints, t: schema.tenants, room: schema.rooms.name })
    .from(schema.complaints)
    .leftJoin(schema.tenants, eq(schema.tenants.id, schema.complaints.tenantId))
    .leftJoin(schema.beds, eq(schema.beds.id, schema.tenants.bedId))
    .leftJoin(schema.rooms, eq(schema.rooms.id, schema.beds.roomId))
    .where(eq(schema.complaints.orgId, org.id))
    .orderBy(desc(schema.complaints.createdAt));
  const shown = rows.filter((r) => (tab === "resolved" ? r.c.status === "resolved" : r.c.status !== "resolved"));
  const notices = await db.select().from(schema.announcements).where(and(eq(schema.announcements.orgId, org.id))).orderBy(desc(schema.announcements.createdAt)).limit(5);
  const props = await getProperties(db, org.id);

  return (
    <>
      <PageHeader
        title="Complaints"
        sub="Raised by tenants from their app. Update the status and they see it instantly."
        actions={<AnnouncementSheetButton action={postAnnouncement} properties={props.map((p) => ({ id: p.id, name: p.name }))} />}
      />
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0">
          <div className="mb-4 flex w-fit gap-1 rounded-full bg-sunken p-1">
            {tabs.map(([k, label]) => (
              <Link
                key={k}
                href={`/app/complaints?tab=${k}`}
                className={cx("rounded-full px-3.5 py-1.5 text-[13.5px]", tab === k ? "bg-paper font-medium shadow-subtle" : "text-graphite hover:text-ink")}
              >
                {label}
                <span className="num ml-1.5 text-graphite">{rows.filter((r) => (k === "resolved" ? r.c.status === "resolved" : r.c.status !== "resolved")).length}</span>
              </Link>
            ))}
          </div>
          {shown.length === 0 ? (
            <Empty icon={<Wrench className="size-8" />} title={tab === "resolved" ? "Nothing resolved yet" : "No open complaints"} body="Tenants raise complaints with a photo from their app." />
          ) : (
            <div className="space-y-3">
              {shown.map(({ c, t, room }) => (
                <Card key={c.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <Avatar name={t?.name ?? "?"} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[14.5px] font-semibold">{c.category}</p>
                        <Chip tone={c.status} />
                      </div>
                      <p className="mt-1 text-[14.5px]">{c.description}</p>
                      <p className="mt-1 text-[12.5px] text-graphite">
                        {t?.name ?? "Tenant"} {room && `· Room ${room}`} · {timeAgo(c.createdAt)}
                      </p>
                      {c.photoKey && (
                        <a href={`/api/files/${c.photoKey}`} target="_blank" className="mt-2 inline-block">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/api/files/${c.photoKey}`} alt="Complaint photo" className="h-24 rounded-[10px] border border-stone object-cover" />
                        </a>
                      )}
                    </div>
                  </div>
                  {c.status !== "resolved" && (
                    <div className="mt-3 flex justify-end gap-2 border-t border-stone pt-3">
                      {c.status === "open" && (
                        <ActionButton action={setComplaintStatus.bind(null, c.id, "in_progress")}>Working on it</ActionButton>
                      )}
                      <ActionButton action={setComplaintStatus.bind(null, c.id, "resolved")} variant="success">
                        Resolved
                      </ActionButton>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <SectionTitle>Notices on the tenant app</SectionTitle>
          <Card className="divide-y divide-stone">
            {notices.length === 0 && (
              <div className="p-6 text-center text-[14px] text-graphite">
                <Megaphone className="mx-auto mb-2 size-6 text-faint" />
                Post water cuts, rule changes or events.
              </div>
            )}
            {notices.map((n) => (
              <div key={n.id} className="p-4">
                <p className="text-[14.5px] font-medium">{n.title}</p>
                <p className="mt-0.5 text-[13.5px] text-graphite">{n.body}</p>
                <p className="mt-1 text-[12px] text-faint">{timeAgo(n.createdAt)}</p>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </>
  );
}
