import Link from "next/link";
import { Logo } from "@/components/brand";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-[720px] px-5 py-8">
      <Link href="/">
        <Logo size={26} />
      </Link>
      <article className="card mt-6 space-y-4 p-7 text-[15px] leading-relaxed md:p-10 [&_h1]:font-display [&_h1]:text-[34px] [&_h1]:leading-tight [&_h2]:pt-3 [&_h2]:text-[16px] [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:text-ink/85">
        {children}
      </article>
    </main>
  );
}
