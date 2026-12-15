import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

/**
 * Home-screen icons (PNG), drawn per client so every PG gets its own:
 *  - with NEXT_PUBLIC_LOGO_URL set to a PNG or JPG in /public, the icon is the client's logo;
 *  - otherwise the app mark (bed) in NEXT_PUBLIC_ACCENT.
 * "maskable" keeps the mark inside the safe zone Android crops to a circle or squircle.
 */
const INK = "#22201d";
const CANVAS = "#f4f2ee";
const DEFAULT_ACCENT = "#4b5be6";

function accent() {
  const raw = (process.env.NEXT_PUBLIC_ACCENT ?? "").trim().replace(/^#/, "");
  return /^[0-9a-fA-F]{6}$/.test(raw) ? `#${raw}` : DEFAULT_ACCENT;
}

/** The client's logo from /public as a data URL, or null (missing, unsupported type, or outside /public). */
async function clientLogo(): Promise<string | null> {
  const url = (process.env.NEXT_PUBLIC_LOGO_URL ?? "").trim();
  if (!url.startsWith("/")) return null;
  const ext = path.extname(url).toLowerCase();
  const type = ext === ".png" ? "image/png" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : null;
  if (!type) return null;
  const pub = path.join(process.cwd(), "public");
  const file = path.normalize(path.join(pub, url));
  if (!file.startsWith(pub + path.sep)) return null;
  try {
    return `data:${type};base64,${(await readFile(file)).toString("base64")}`;
  } catch {
    return null;
  }
}

/** size: output square in px. mode "any": rounded tile on transparent; "full": edge-to-edge square (iOS, maskable). */
export async function appIcon(size: number, mode: "any" | "full" | "maskable") {
  const logo = await clientLogo();
  const radius = mode === "any" ? Math.round(size * 0.28) : 0;
  // Share of the square the mark takes: maskable keeps it within Android's 80% safe circle.
  const markShare = mode === "maskable" ? 0.62 : mode === "full" ? 0.74 : 0.8;
  const mark = Math.round(size * markShare);

  const body = logo ? (
    // eslint-disable-next-line @next/next/no-img-element
    // "any" and "full": the logo fills the icon; "maskable": it sits inside the safe zone on a light square.
    <img src={logo} width={mode === "maskable" ? mark : size} height={mode === "maskable" ? mark : size} style={{ objectFit: "cover", borderRadius: mode === "maskable" ? Math.round(mark * 0.22) : radius }} alt="" />
  ) : (
    <svg width={mark} height={mark} viewBox="4 4 24 24">
      <path d="M8 21v-9m0 5h16v4m0-4v-1.5a3 3 0 0 0-3-3h-6v4.5" stroke={CANVAS} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="11.5" cy="14" r="1.8" fill={accent()} />
    </svg>
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: size,
          height: size,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: logo ? (mode === "maskable" ? CANVAS : "transparent") : INK,
          borderRadius: radius,
        }}
      >
        {body}
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
