import type { Metadata, Viewport } from "next";
import "./globals.css";

const appName = process.env.NEXT_PUBLIC_APP_NAME || "PG Manager";

export const metadata: Metadata = {
  title: { default: appName, template: `%s · ${appName}` },
  description: "Rent, beds, tenants and food for PGs and hostels, in one app.",
  appleWebApp: { capable: true, title: appName, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f2ee" },
    { media: "(prefers-color-scheme: dark)", color: "#15151c" },
  ],
  width: "device-width",
  initialScale: 1,
};

// Applies the saved theme before paint (no flash).
const themeScript = `try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches&&localStorage.getItem('theme-auto')==='1'))document.documentElement.classList.add('dark')}catch(e){}`;

// Per-client accent colour (validated so it can't inject CSS).
// Accepts "0f766e" or "#0f766e" (in .env files an unquoted # starts a comment).
const rawAccent = (process.env.NEXT_PUBLIC_ACCENT ?? "").trim().replace(/^#/, "");
const accent = /^[0-9a-fA-F]{6}$/.test(rawAccent) ? `#${rawAccent}` : null;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {accent && <style>{`:root,.dark{--accent:${accent};--accent-soft:color-mix(in oklab,${accent} 14%,var(--paper))}`}</style>}
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
