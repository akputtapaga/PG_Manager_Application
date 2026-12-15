import { execSync } from "node:child_process";

export default function globalSetup() {
  const url = process.env.TEST_DATABASE_URL || "postgres://postgres@localhost:5432/pgmanager_test";
  execSync("npx tsx scripts/seed.ts --reset", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
}
