import { drizzle as drizzlePg, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type DB = PostgresJsDatabase<typeof schema>;

/**
 * - DATABASE_URL set   -> real Postgres (Supabase, Neon, Railway, your own server).
 * - DATABASE_URL empty -> PGlite: an embedded Postgres saved in ./.data (zero setup, for local demos only).
 */
export async function createDb(): Promise<{ db: DB; kind: "postgres" | "pglite"; close: () => Promise<void> }> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const client = postgres(url, { prepare: false, max: process.env.VERCEL ? 1 : 10, onnotice: () => {} });
    return { db: drizzlePg(client, { schema }), kind: "postgres", close: () => client.end() };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { mkdirSync } = await import("node:fs");
  const dir = process.env.PGLITE_DIR || "./.data/pglite";
  mkdirSync(dir, { recursive: true }); // PGlite needs the folder to exist on a fresh copy
  const client = new PGlite(dir);
  return { db: drizzle(client, { schema }) as unknown as DB, kind: "pglite", close: () => client.close() };
}

export async function runMigrations(db: DB, kind: "postgres" | "pglite") {
  const folder = { migrationsFolder: "./drizzle" };
  if (kind === "postgres") {
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    await migrate(db, folder);
  } else {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrate(db as any, folder);
  }
}
