import Link from "next/link";
import { tenantLogin } from "@/app/actions/auth";
import { Logo } from "@/components/brand";
import { ActionForm, Submit, ToastProvider } from "@/components/client";
import { Input } from "@/components/ui";

export const metadata = { title: "Tenant login" };

export default function TenantLogin() {
  const demo = process.env.NEXT_PUBLIC_DEMO_MODE === "1";
  return (
    <ToastProvider>
      <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col px-6 py-8">
        <Logo />
        <div className="flex flex-1 flex-col justify-center">
          <h1 className="font-display text-[40px] leading-[1.05]">Your PG, in your pocket</h1>
          <p className="mt-2 text-[15px] text-graphite">Pay rent, download receipts, raise complaints and skip meals.</p>
          <ActionForm action={tenantLogin} className="mt-8 space-y-4">
            <Input label="Mobile number" name="phone" inputMode="tel" autoComplete="tel" placeholder="98450 12345" required defaultValue={demo ? "9845012345" : undefined} />
            <Input label="4-digit PIN" name="pin" inputMode="numeric" type="password" maxLength={4} pattern="\d{4}" autoComplete="current-password" required defaultValue={demo ? "1234" : undefined} />
            <Submit size="lg" className="w-full" pendingText="Signing in…">
              Sign in
            </Submit>
          </ActionForm>
          <p className="mt-6 text-[13.5px] text-graphite">Forgot your PIN? Ask your PG owner to reset it.</p>
        </div>
        <p className="flex flex-wrap gap-x-4 text-[13px] text-faint">
          <Link href="/login">PG owner? Sign in here</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </p>
      </main>
    </ToastProvider>
  );
}
