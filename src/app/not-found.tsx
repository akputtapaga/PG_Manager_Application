import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-center px-6 text-center">
      <p className="font-display text-[72px] leading-none text-faint">404</p>
      <h1 className="font-display mt-2 text-[30px]">This page isn&apos;t here</h1>
      <p className="mt-2 text-graphite">The link may be old or mistyped.</p>
      <Link href="/" className={buttonClass("primary", "md") + " mx-auto mt-6"}>
        Go home
      </Link>
    </main>
  );
}
