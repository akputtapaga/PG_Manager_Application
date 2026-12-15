import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * File storage for ID documents, selfies, complaint photos and property photos.
 * - SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY set -> private Supabase Storage bucket (works on Vercel).
 * - otherwise -> ./.data/uploads on this server's disk (fine for local use and VPS hosting).
 * Files are never public: they are served through /api/files, which checks who is asking.
 */
const BUCKET = process.env.SUPABASE_BUCKET || "pg-files";
const LOCAL_DIR = path.join(process.cwd(), ".data", "uploads");
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];
const MAX_BYTES = 6 * 1024 * 1024;

function supabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url: url.replace(/\/$/, ""), key } : null;
}

export class UploadError extends Error {}

/** The file's first bytes must match the type the browser claims (stops renamed scripts/HTML). */
function looksLike(type: string, b: Buffer) {
  if (type === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (type === "image/png") return b.toString("latin1", 1, 4) === "PNG";
  if (type === "image/webp") return b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP";
  if (type === "image/heic") return b.toString("latin1", 4, 8) === "ftyp";
  if (type === "application/pdf") return b.toString("latin1", 0, 5) === "%PDF-";
  return false;
}

export async function saveFile(file: File, folder: string): Promise<string> {
  if (!file || file.size === 0) throw new UploadError("No file selected");
  if (file.size > MAX_BYTES) throw new UploadError("File is larger than 6 MB");
  if (!ALLOWED.includes(file.type)) throw new UploadError("Upload a photo (JPG, PNG, WEBP) or a PDF");
  const bytes0 = Buffer.from(await file.slice(0, 16).arrayBuffer());
  if (!looksLike(file.type, bytes0)) throw new UploadError("That file doesn't look like a real photo or PDF");
  const ext = file.type === "application/pdf" ? "pdf" : file.type.split("/")[1].replace("jpeg", "jpg");
  const key = `${folder}/${crypto.randomUUID()}.${ext}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  const sb = supabase();
  if (sb) {
    const res = await fetch(`${sb.url}/storage/v1/object/${BUCKET}/${key}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${sb.key}`, "Content-Type": file.type, "x-upsert": "true" },
      body: bytes,
    });
    if (!res.ok) throw new UploadError(`Storage error ${res.status}`);
  } else {
    const full = path.join(LOCAL_DIR, key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, bytes);
  }
  return key;
}

export async function readFile(key: string): Promise<{ body: Buffer; type: string } | null> {
  if (key.includes("..")) return null;
  const type = key.endsWith(".pdf") ? "application/pdf" : key.endsWith(".png") ? "image/png" : key.endsWith(".webp") ? "image/webp" : "image/jpeg";
  const sb = supabase();
  if (sb) {
    const res = await fetch(`${sb.url}/storage/v1/object/authenticated/${BUCKET}/${key}`, {
      headers: { Authorization: `Bearer ${sb.key}` },
    });
    if (!res.ok) return null;
    return { body: Buffer.from(await res.arrayBuffer()), type };
  }
  try {
    return { body: await fs.readFile(path.join(LOCAL_DIR, key)), type };
  } catch {
    return null;
  }
}
