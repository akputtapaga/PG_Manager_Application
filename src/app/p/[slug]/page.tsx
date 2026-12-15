import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { Check, MapPin, Phone, Snowflake, Users } from "lucide-react";
import { getDb, schema } from "@/db";
import { getBedMap } from "@/lib/queries";
import { periodOf } from "@/lib/billing";
import { inr, todayIST } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import { Logo } from "@/components/brand";
import { Card, buttonClass } from "@/components/ui";
import { ToastProvider, WhatsAppIcon } from "@/components/client";
import { submitLead } from "@/app/actions/tenant";
import { LeadForm } from "./form";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const db = await getDb();
  const [p] = await db.select().from(schema.properties).where(eq(schema.properties.slug, (await params).slug));
  return p ? { title: `${p.name}, ${p.area ?? p.city ?? ""}`, description: p.description ?? undefined } : {};
}

export default async function Listing({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const db = await getDb();
  const [p] = await db.select().from(schema.properties).where(eq(schema.properties.slug, slug));
  if (!p || !p.listed) notFound();
  const [org] = await db.select().from(schema.orgs).where(eq(schema.orgs.id, p.orgId));
  const today = todayIST();
  const rooms = await getBedMap(db, p.orgId, p.id, periodOf(today), today);
  // Group by sharing + AC into "room types" with live vacancy.
  const types = new Map<string, { sharing: number; ac: boolean; from: number; vacant: number; total: number }>();
  for (const r of rooms) {
    const k = `${r.sharing}-${r.ac}`;
    const v = r.beds.filter((b) => b.state === "vacant").length;
    const cur = types.get(k) ?? { sharing: r.sharing, ac: r.ac, from: r.rent, vacant: 0, total: 0 };
    cur.from = Math.min(cur.from, r.rent);
    cur.vacant += v;
    cur.total += r.beds.length;
    types.set(k, cur);
  }
  const list = [...types.values()].sort((a, b) => a.sharing - b.sharing || Number(a.ac) - Number(b.ac));
  const vacantTotal = list.reduce((a, t) => a + t.vacant, 0);
  const label = (s: number) => (s === 1 ? "Single room" : s === 2 ? "Double sharing" : s === 3 ? "Triple sharing" : `${s}-sharing`);

  return (
    <ToastProvider>
      <div className="min-h-dvh">
        <header className="mx-auto flex max-w-[1080px] items-center justify-between px-5 py-5">
          <Logo size={26} name={org!.name} />
          {org!.phone && (
            <a href={`tel:+91${org!.phone}`} className={buttonClass("secondary", "sm")}>
              <Phone className="size-4" /> Call
            </a>
          )}
        </header>
        <main className="mx-auto grid max-w-[1080px] gap-8 px-5 pb-16 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="flex items-center gap-1.5 text-[14px] text-graphite">
              <MapPin className="size-4" /> {[p.area, p.city].filter(Boolean).join(", ")}
            </p>
            <h1 className="font-display mt-2 text-[44px] leading-[1.02] md:text-[60px]">{p.name}</h1>
            <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-ink px-3.5 py-1.5 text-[13.5px] text-canvas">
              <Users className="size-4" /> {p.gender === "boys" ? "For men" : p.gender === "girls" ? "For women" : "Co-living"} ·{" "}
              {vacantTotal > 0 ? `${vacantTotal} beds available now` : "Fully booked · join the waitlist"}
            </p>
            {p.description && <p className="mt-6 max-w-[56ch] text-[16.5px] leading-relaxed text-ink/80">{p.description}</p>}

            <h2 className="mt-10 mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-graphite">Rooms & rent</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {list.map((t) => (
                <Card key={`${t.sharing}-${t.ac}`} className="p-5">
                  <div className="flex items-start justify-between">
                    <p className="text-[16px] font-semibold">
                      {label(t.sharing)} {t.ac && <Snowflake className="ml-1 inline size-4 text-graphite" aria-label="AC" />}
                    </p>
                    <span className={"rounded-full px-2.5 py-0.5 text-[12px] font-medium " + (t.vacant ? "bg-paid-soft text-paid" : "bg-sunken text-graphite")}>
                      {t.vacant ? `${t.vacant} free` : "Full"}
                    </span>
                  </div>
                  <p className="font-display num mt-3 text-[34px] leading-none">
                    {inr(t.from)}
                    <span className="ml-1 font-sans text-[14px] text-graphite">/month</span>
                  </p>
                  <p className="mt-1 text-[13px] text-graphite">{t.ac ? "Air-conditioned · " : ""}food & Wi-Fi included</p>
                </Card>
              ))}
            </div>

            {p.amenities.length > 0 && (
              <>
                <h2 className="mt-10 mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-graphite">What&apos;s included</h2>
                <ul className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-[15px] sm:grid-cols-3">
                  {p.amenities.map((a) => (
                    <li key={a} className="flex items-center gap-2">
                      <Check className="size-4 text-paid" /> {a}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {p.address && (
              <p className="mt-10 text-[14px] text-graphite">
                {p.address}{" "}
                {p.mapUrl && (
                  <a href={p.mapUrl} target="_blank" className="font-medium text-ink underline underline-offset-4">
                    Open in Maps
                  </a>
                )}
              </p>
            )}
          </div>
          <aside className="lg:sticky lg:top-6 lg:self-start">
            <Card className="p-5 md:p-6">
              <h2 className="font-display text-[26px] leading-tight">Book a visit</h2>
              <p className="mt-1 text-[14px] text-graphite">Leave your number and we&apos;ll call you today.</p>
              <LeadForm action={submitLead.bind(null, slug)} />
              {org!.phone && (
                <a
                  href={waLink(org!.phone, `Hi, I'm interested in a bed at ${p.name}. Is it available?`)}
                  target="_blank"
                  className={buttonClass("secondary", "md") + " mt-3 w-full"}
                >
                  <WhatsAppIcon className="size-4" /> Chat on WhatsApp
                </a>
              )}
            </Card>
          </aside>
        </main>
        <footer className="mx-auto flex max-w-[1080px] gap-4 px-5 pb-10 text-[13px] text-faint">
          <span>© {org!.name}</span>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
        </footer>
      </div>
    </ToastProvider>
  );
}
