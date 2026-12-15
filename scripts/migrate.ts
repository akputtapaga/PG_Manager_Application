import "dotenv/config";
import { createDb, runMigrations } from "../src/db/connect";

async function main() {
  const { db, kind, close } = await createDb();
  console.log(`Running migrations on ${kind === "postgres" ? "Postgres (DATABASE_URL)" : "local PGlite (.data/pglite)"}...`);
  await runMigrations(db, kind);
  await close();
  console.log("Database is up to date.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
