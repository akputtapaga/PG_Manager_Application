import Link from "next/link";
import { asc, inArray } from "drizzle-orm";
import { ArrowLeft, ExternalLink, Snowflake } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { schema } from "@/db";
import { getProperties } from "@/lib/queries";
import { inr } from "@/lib/format";
import { Card, Input, PageHeader, Select, Textarea, buttonClass } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { addProperty, addRoom, updateProperty, updateRoom } from "@/app/actions/owner";
import { EditRoomButton, SheetForm } from "./client";

export const metadata = { title: "Properties" };

export default async function Properties({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { org, db, user } = await requireOwner();
  const props = await getProperties(db, org.id);
  const rooms = props.length
    ? await db.select().from(schema.rooms).where(inArray(schema.rooms.propertyId, props.map((p) => p.id))).orderBy(asc(schema.rooms.floor), asc(schema.rooms.name))
    : [];
  const welcome = (await searchParams).welcome;
  const isOwner = user.role === "owner";

  const addPropertyForm = (
    <ActionForm action={addProperty} className="space-y-3">
      <Input label="Property name" name="name" placeholder="Sai Comfort Boys PG" required />
      <div className="grid grid-cols-2 gap-3">
        <Input label="Area" name="area" placeholder="Koramangala" />
        <Input label="City" name="city" placeholder="Bengaluru" />
      </div>
      <Input label="Full address" name="address" />
      <Select label="For" name="gender" defaultValue="boys">
        <option value="boys">Boys / men</option>
        <option value="girls">Girls / women</option>
        <option value="coliving">Co-living (everyone)</option>
      </Select>
      <p className="pt-2 text-[13.5px] font-medium">Quick layout (you can edit each room later)</p>
      <div className="grid grid-cols-2 gap-3">
        <Input label="Floors" name="floors" type="number" min={0} defaultValue={3} />
        <Input label="Rooms per floor" name="roomsPerFloor" type="number" min={0} defaultValue={4} />
        <Input label="Beds per room" name="sharing" type="number" min={1} max={8} defaultValue={2} />
        <Input label="Rent per bed (₹)" name="rent" type="number" min={0} defaultValue={8000} />
      </div>
      <Submit className="w-full" size="lg">
        Create property
      </Submit>
    </ActionForm>
  );

  return (
    <>
      <Link href="/app/settings" className="mb-4 inline-flex items-center gap-1.5 text-[14px] text-graphite hover:text-ink">
        <ArrowLeft className="size-4" /> Settings
      </Link>
      <PageHeader
        title="Properties"
        sub={welcome ? "Welcome! Start by adding your PG building, its floors and rooms." : `${props.length} properties · ${rooms.length} rooms`}
        actions={isOwner && props.length > 0 && <SheetForm label="Add property" title="New property">{addPropertyForm}</SheetForm>}
      />
      {props.length === 0 && isOwner && <Card className="max-w-xl p-6">{addPropertyForm}</Card>}
      <div className="space-y-8">
        {props.map((p) => {
          const rs = rooms.filter((r) => r.propertyId === p.id);
          return (
            <section key={p.id}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-[26px]">{p.name}</h2>
                <div className="flex flex-wrap gap-2">
                  <a href={`/p/${p.slug}`} target="_blank" className={buttonClass("ghost", "sm")}>
                    <ExternalLink className="size-4" /> Public page
                  </a>
                  {isOwner && (
                    <SheetForm label="Edit listing" title={p.name} small>
                      <ActionForm action={updateProperty} className="space-y-3">
                        <input type="hidden" name="id" value={p.id} />
                        <Input label="Name" name="name" defaultValue={p.name} required />
                        <div className="grid grid-cols-2 gap-3">
                          <Input label="Area" name="area" defaultValue={p.area ?? ""} />
                          <Input label="City" name="city" defaultValue={p.city ?? ""} />
                        </div>
                        <Input label="Address" name="address" defaultValue={p.address ?? ""} />
                        <Select label="For" name="gender" defaultValue={p.gender}>
                          <option value="boys">Boys / men</option>
                          <option value="girls">Girls / women</option>
                          <option value="coliving">Co-living</option>
                        </Select>
                        <Textarea label="Description" name="description" defaultValue={p.description ?? ""} />
                        <Input label="Amenities (comma separated)" name="amenities" defaultValue={p.amenities.join(", ")} />
                        <Input label="Google Maps link" name="mapUrl" defaultValue={p.mapUrl ?? ""} />
                        <label className="flex items-center gap-2 text-[14px]">
                          <input type="checkbox" name="listed" defaultChecked={p.listed} className="size-4 accent-[var(--accent)]" /> Show the public listing page
                        </label>
                        <Submit className="w-full">Save</Submit>
                      </ActionForm>
                    </SheetForm>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {rs.map((r) => (
                  <Card key={r.id} className="p-4">
                    <div className="flex items-start justify-between">
                      <p className="text-[16px] font-semibold">
                        {r.name} {r.ac && <Snowflake className="inline size-3.5 text-graphite" />}
                      </p>
                      {isOwner && (
                        <EditRoomButton title={`Room ${r.name}`}>
                          <ActionForm action={updateRoom} className="space-y-3">
                            <input type="hidden" name="id" value={r.id} />
                            <Input label="Room number" name="name" defaultValue={r.name} />
                            <div className="grid grid-cols-2 gap-3">
                              <Input label="Beds" name="sharing" type="number" min={1} max={8} defaultValue={r.sharing} />
                              <Input label="Rent per bed (₹)" name="rent" type="number" defaultValue={r.rent} />
                            </div>
                            <label className="flex items-center gap-2 text-[14px]">
                              <input type="checkbox" name="ac" defaultChecked={r.ac} className="size-4" /> Air-conditioned
                            </label>
                            <p className="text-[12.5px] text-graphite">New rent applies to new tenants. Change a current tenant&apos;s rent from their profile.</p>
                            <Submit className="w-full">Save room</Submit>
                          </ActionForm>
                        </EditRoomButton>
                      )}
                    </div>
                    <p className="text-[13px] text-graphite">
                      Floor {r.floor} · {r.sharing} beds
                    </p>
                    <p className="num mt-1 text-[14px]">{inr(r.rent)}/bed</p>
                  </Card>
                ))}
                {isOwner && (
                  <SheetForm label="+ Add room" title={`Add a room to ${p.name}`} tile>
                    <ActionForm action={addRoom} className="space-y-3">
                      <input type="hidden" name="propertyId" value={p.id} />
                      <div className="grid grid-cols-2 gap-3">
                        <Input label="Room number" name="name" required />
                        <Input label="Floor" name="floor" type="number" min={0} defaultValue={1} />
                        <Input label="Beds" name="sharing" type="number" min={1} max={8} defaultValue={2} />
                        <Input label="Rent per bed (₹)" name="rent" type="number" required />
                      </div>
                      <label className="flex items-center gap-2 text-[14px]">
                        <input type="checkbox" name="ac" className="size-4" /> Air-conditioned
                      </label>
                      <Submit className="w-full">Add room</Submit>
                    </ActionForm>
                  </SheetForm>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
