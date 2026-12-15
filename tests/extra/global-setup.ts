import { execSync } from "node:child_process";
import postgres from "postgres";

export const ADMIN = process.env.TEST_ADMIN_URL || "postgres://postgres@localhost:5432/postgres";
export const EXTRA_DB = process.env.EXTRA_DATABASE_URL || "postgres://postgres@localhost:5432/pgmanager_extra";
export const FRESH_DB = process.env.FRESH_DATABASE_URL || "postgres://postgres@localhost:5432/pgmanager_fresh";

export default async function globalSetup() {
  const admin = postgres(ADMIN, { onnotice: () => {} });
  for (const url of [EXTRA_DB, FRESH_DB]) {
    const name = new URL(url).pathname.slice(1);
    await admin.unsafe(`drop database if exists ${name} with (force)`);
    await admin.unsafe(`create database ${name}`);
  }
  await admin.end();
  // The "time travel" server gets the demo PG; the fresh one starts empty (first-run setup).
  execSync("npx tsx scripts/migrate.ts && npx tsx scripts/seed.ts --reset", { stdio: "inherit", env: { ...process.env, DATABASE_URL: EXTRA_DB } });
  execSync("npx tsx scripts/migrate.ts", { stdio: "inherit", env: { ...process.env, DATABASE_URL: FRESH_DB } });
}
