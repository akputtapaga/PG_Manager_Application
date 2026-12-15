import { getDb, schema } from "@/db";

export const metadata = { title: "Privacy policy" };
export const dynamic = "force-dynamic";

/**
 * Plain-language privacy notice for the PG's residents. It is a starting template:
 * the PG owner should have it reviewed for their business.
 */
export default async function Privacy() {
  const db = await getDb();
  const [org] = await db.select().from(schema.orgs).limit(1);
  const name = org?.name ?? "This PG";
  const contact = [org?.email, org?.phone].filter(Boolean).join(" · ") || "the PG office";
  return (
    <>
      <h1>Privacy policy</h1>
      <p>
        This app is run by <b>{name}</b> to manage stays, rent and services for its residents. This page explains what we collect and why.
      </p>
      <h2>What we collect</h2>
      <ul>
        <li>Your name, mobile number, email, home address, date of birth, company or college, and an emergency contact.</li>
        <li>Your ID document, its number, and a photo of you, for identity and police verification. If you use Aadhaar, share only a masked copy; we store only the last 4 digits of the number.</li>
        <li>Your signature on the stay agreement.</li>
        <li>Your bills, payments and payment references, meal choices, complaints and photos you upload.</li>
      </ul>
      <h2>Why we use it</h2>
      <ul>
        <li>To manage your stay, rent, deposit, electricity and food.</li>
        <li>To send you bills, reminders and receipts, including on WhatsApp.</li>
        <li>For safety, and for police or legal verification when required by law.</li>
      </ul>
      <h2>Who can see it</h2>
      <p>
        Only {name}&apos;s owner and authorised managers. ID documents and photos are private files, not public links. We do not sell your data. Payment apps
        and WhatsApp handle payments and messages under their own terms.
      </p>
      <h2>How long we keep it</h2>
      <p>For your stay, and afterwards only as long as needed for accounts, deposit settlement and legal requirements.</p>
      <h2>Your choices</h2>
      <p>
        You can ask us to correct your details, or to delete them after you move out (except records we must keep by law). Contact: {contact}.
      </p>
    </>
  );
}
