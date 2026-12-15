import { appIcon } from "@/lib/app-icon";

// Drawn on request so each client's name, logo and colour from .env are used without a rebuild.
export const dynamic = "force-dynamic";

const ICONS: Record<string, [number, "any" | "full" | "maskable"]> = {
  "192.png": [192, "any"],
  "512.png": [512, "any"],
  "maskable-512.png": [512, "maskable"],
};

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const icon = ICONS[(await params).name];
  if (!icon) return new Response("Not found", { status: 404 });
  return appIcon(icon[0], icon[1]);
}
