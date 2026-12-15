import "server-only";
import { createDb, runMigrations, type DB } from "./connect";
import * as schema from "./schema";

export type { DB };

const g = globalThis as unknown as { __db?: Promise<DB> };

async function init(): Promise<DB> {
  if (!process.env.DATABASE_URL && (process.env.VERCEL || process.env.NODE_ENV === "production" && process.env.REQUIRE_DATABASE_URL)) {
    throw new Error("DATABASE_URL is not set. Add your Postgres connection string in the hosting settings.");
  }
  const { db, kind } = await createDb();
  // PGlite is a local demo database: create its tables automatically on first use.
  if (kind === "pglite") await runMigrations(db, kind);
  return db;
}

export function getDb(): Promise<DB> {
  if (!g.__db) g.__db = init();
  return g.__db;
}

export { schema };
