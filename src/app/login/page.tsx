import Link from "next/link";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getOwnerSession } from "@/lib/auth";
import { ownerLogin } from "@/app/actions/auth";
import { AuthShell } from "@/components/brand";
import { ActionForm, Submit, ToastProvider } from "@/components/client";
import { Input } from "@/components/ui";

export const metadata = { title: "Sign in" };

export default async function Login() {
  if (await getOwnerSession()) redirect("/app");
  // A brand-new install has no owner yet: send them to first-run setup instead of a login that can't work.
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.users);
  if (n === 0) redirect("/setup");
  const demo = process.env.NEXT_PUBLIC_DEMO_MODE === "1";
  return (
    <ToastProvider>
      <AuthShell title="Welcome back" sub="Sign in to manage your PG.">
        <ActionForm action={ownerLogin} className="space-y-4">
          <Input label="Email" name="email" type="email" autoComplete="email" required defaultValue={demo ? "demo@pgmanager.in" : undefined} />
          <Input label="Password" name="password" type="password" autoComplete="current-password" required defaultValue={demo ? "demo1234" : undefined} />
          <Submit size="lg" className="mt-2 w-full" pendingText="Signing in…">
            Sign in
          </Submit>
        </ActionForm>
        <p className="mt-6 text-[14px] text-graphite">
          Staying at the PG?{" "}
          <Link href="/t/login" className="font-medium text-ink underline underline-offset-4">
            Tenant login
          </Link>
        </p>
      </AuthShell>
    </ToastProvider>
  );
}
