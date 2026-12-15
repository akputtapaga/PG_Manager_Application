import { desc, eq } from "drizzle-orm";
import { Inbox, Phone, ExternalLink } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { schema } from "@/db";
import { getProperties } from "@/lib/queries";
import { fmtDate, timeAgo } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import { Avatar, Card, Chip, Empty, LinkButton, PageHeader, buttonClass } from "@/components/ui";
import { WhatsAppIcon } from "@/components/client";
import { ActionButton } from "@/components/owner-buttons";
import { setLeadStatus } from "@/app/actions/owner";

export const metadata = { title: "Enquiries" };

export default async function Leads() {
  const { org, db } = await requireOwner();
  const props = await getProperties(db, org.id);
  const rows = await db
    .select({ l: schema.leads, prop: schema.properties.name })
    .from(schema.leads)
    .leftJoin(schema.properties, eq(schema.properties.id, schema.leads.propertyId))
    .where(eq(schema.leads.orgId, org.id))
    .orderBy(desc(schema.leads.createdAt));
  return (
    <>
      <PageHeader
        title="Enquiries"
        sub="From your public listing page. Share it on Google Maps, Instagram and NoBroker."
        actions={props.map((p) => (
          <a key={p.id} href={`/p/${p.slug}`} target="_blank" className={buttonClass("secondary")}>
            <ExternalLink className="size-4" /> {props.length > 1 ? p.name : "Listing page"}
          </a>
        ))}
      />
      {rows.length === 0 ? (
        <Empty icon={<Inbox className="size-8" />} title="No enquiries yet" body="When someone fills the form on your listing page, they appear here." />
      ) : (
        <Card className="divide-y divide-stone">
          {rows.map(({ l, prop }) => (
            <div key={l.id} className="flex flex-wrap items-center gap-3 p-4">
              <Avatar name={l.name} />
              <div className="min-w-[200px] flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-[15px] font-medium">{l.name}</p>
                  <Chip tone={l.status} />
                </div>
                <p className="text-[13px] text-graphite">
                  {prop} · {l.sharing ? `${l.sharing}-sharing` : "Any room"} {l.moveIn && `· from ${fmtDate(l.moveIn, { short: true })}`} · {timeAgo(l.createdAt)}
                </p>
                {l.message && <p className="mt-1 text-[14px]">“{l.message}”</p>}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <a href={`tel:+91${l.phone}`} className={buttonClass("secondary", "sm")}>
                  <Phone className="size-4" /> Call
                </a>
                <a
                  href={waLink(l.phone, `Hi ${l.name.split(" ")[0]}, thanks for your enquiry about ${prop ?? org.name}. When would you like to visit?`)}
                  target="_blank"
                  className={buttonClass("secondary", "sm")}
                >
                  <WhatsAppIcon className="size-4" /> Reply
                </a>
                {l.status === "new" && <ActionButton action={setLeadStatus.bind(null, l.id, "contacted")}>Contacted</ActionButton>}
                {(l.status === "contacted" || l.status === "new") && <ActionButton action={setLeadStatus.bind(null, l.id, "visited")}>Visited</ActionButton>}
                {l.status !== "converted" && l.status !== "lost" && (
                  <>
                    <LinkButton href="/app/tenants/new" size="sm">
                      Book bed
                    </LinkButton>
                    <ActionButton action={setLeadStatus.bind(null, l.id, "lost")} variant="ghost">
                      Lost
                    </ActionButton>
                  </>
                )}
              </div>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
