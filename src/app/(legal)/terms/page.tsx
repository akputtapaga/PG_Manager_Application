import Link from "next/link";
import { getDb, schema } from "@/db";

export const metadata = { title: "Terms of use" };
export const dynamic = "force-dynamic";

export default async function Terms() {
  const db = await getDb();
  const [org] = await db.select().from(schema.orgs).limit(1);
  const name = org?.name ?? "This PG";
  return (
    <>
      <h1>Terms of use</h1>
      <p>
        This app is provided by <b>{name}</b> for its residents and staff. By using it you agree to these terms.
      </p>
      <h2>Your account</h2>
      <ul>
        <li>Keep your PIN or password private. You are responsible for actions taken with it.</li>
        <li>Give true details. False ID or details can end your stay.</li>
      </ul>
      <h2>Payments</h2>
      <ul>
        <li>Rent, deposits and charges follow your stay agreement with {name}.</li>
        <li>A UPI payment counts once {name} confirms it was received. Keep your UPI reference (UTR) until then.</li>
      </ul>
      <h2>Fair use</h2>
      <p>Don&apos;t misuse the app, upload harmful content, or try to access other residents&apos; information.</p>
      <h2>Availability</h2>
      <p>We try to keep the app running at all times, but it may be unavailable sometimes. Contact the PG office for anything urgent.</p>
      <p>
        See also the <Link href="/privacy" className="underline underline-offset-4">privacy policy</Link>.
      </p>
    </>
  );
}
