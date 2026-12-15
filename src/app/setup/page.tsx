import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { firstRunSetup } from "@/app/actions/auth";
import { AuthShell } from "@/components/brand";
import { ActionForm, Submit, ToastProvider } from "@/components/client";
import { Input } from "@/components/ui";

export const metadata = { title: "Set up" };
// Depends on whether an owner exists yet, so it must never be pre-rendered.
export const dynamic = "force-dynamic";

export default async function Setup() {
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.users);
  if (n > 0) redirect("/login");
  return (
    <ToastProvider>
      <AuthShell title="Set up your PG" sub="Create the owner account. You can add properties, rooms and beds next.">
        <ActionForm action={firstRunSetup} className="space-y-4">
          {process.env.SETUP_CODE && <Input label="Setup code" name="setupCode" autoComplete="off" hint="Shown when this app was installed" required />}
          <Input label="PG / business name" name="business" placeholder="Sai Comfort PG" required />
          <Input label="Your name" name="name" placeholder="Suresh Kumar" required />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Mobile" name="phone" inputMode="tel" placeholder="98450 00000" required />
            <Input label="Email" name="email" type="email" required />
          </div>
          <Input label="Password" name="password" type="password" minLength={8} hint="8+ characters" required />
          <Submit size="lg" className="mt-2 w-full" pendingText="Creating…">
            Create account
          </Submit>
        </ActionForm>
      </AuthShell>
    </ToastProvider>
  );
}
