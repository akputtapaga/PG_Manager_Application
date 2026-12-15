/**
 * App mark. Rebrand per client WITHOUT editing code (so updates stay clean):
 *   NEXT_PUBLIC_APP_NAME  = name shown in the header
 *   NEXT_PUBLIC_LOGO_URL  = a square logo, e.g. /client-logo.png placed in /public
 *   NEXT_PUBLIC_ACCENT    = main button colour, e.g. #0f766e
 */
export function Logo({ size = 28, withName = true, name }: { size?: number; withName?: boolean; name?: string }) {
  const logo = process.env.NEXT_PUBLIC_LOGO_URL;
  return (
    <span className="inline-flex items-center gap-2.5">
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="" width={size} height={size} className="rounded-[9px] object-cover" style={{ width: size, height: size }} />
      ) : (
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="9" fill="var(--ink)" />
        <path d="M8 21v-9m0 5h16v4m0-4v-1.5a3 3 0 0 0-3-3h-6v4.5" stroke="var(--canvas)" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="11.5" cy="14" r="1.8" fill="var(--accent)" />
      </svg>
      )}
      {withName && (
        <span className="font-display text-[21px] leading-none">{name ?? process.env.NEXT_PUBLIC_APP_NAME ?? "PG Manager"}</span>
      )}
    </span>
  );
}

/** Split auth layout: form on the left, a warm product panel on the right (desktop). */
export function AuthShell({ children, title, sub }: { children: React.ReactNode; title: string; sub: string }) {
  return (
    <main className="grid min-h-dvh md:grid-cols-[1fr_1.05fr]">
      <section className="flex flex-col px-6 py-8 md:px-14">
        <Logo />
        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-10">
          <h1 className="font-display text-[40px] leading-[1.05]">{title}</h1>
          <p className="mt-2 text-[15px] text-graphite">{sub}</p>
          <div className="mt-8">{children}</div>
        </div>
        <p className="text-[12px] text-faint">Your data stays in your own database.</p>
      </section>
      <aside className="relative hidden overflow-hidden bg-[#e9e4dc] md:block dark:bg-[#1b1b23]">
        <div className="absolute inset-0 bg-[radial-gradient(80%_60%_at_70%_20%,#f6efe4_0,transparent_60%)] dark:bg-none" />
        <div className="relative flex h-full flex-col justify-end p-14">
          <div className="card mb-6 w-[340px] p-5 shadow-float">
            <p className="text-[13px] text-graphite">Collected this month</p>
            <p className="font-display num mt-1 text-[44px] leading-none">₹3,86,500</p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-sunken">
              <div className="h-full w-[78%] rounded-full bg-paid" />
            </div>
            <p className="mt-2 text-[12.5px] text-graphite">78% of ₹4,95,000 · 6 tenants pending</p>
          </div>
          <div className="grid w-[420px] grid-cols-6 gap-1.5">
            {"PPPDPVPPOPPPDPVPPPPNPPPD".split("").map((c, i) => (
              <span
                key={i}
                className={
                  "h-9 rounded-lg " +
                  (c === "P" ? "bg-paid/85" : c === "D" ? "bg-due/80" : c === "O" ? "bg-overdue/85" : c === "N" ? "bg-notice/50" : "hatch bg-paper/60")
                }
              />
            ))}
          </div>
          <p className="font-display mt-8 max-w-sm text-[28px] leading-[1.15]">Every bed, every rupee, on one screen.</p>
        </div>
      </aside>
    </main>
  );
}
