/**
 * Reset a login's password when a PG owner (or manager) forgets it.
 *   npm run reset-password -- owner@email.com
 *   npm run reset-password -- owner@email.com NewPassword123
 * Without a new password, a random one is generated and printed.
 * Uses DATABASE_URL from .env (or the local demo database).
 */
import "dotenv/config";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { createDb } from "../src/db/connect";
import { users } from "../src/db/schema";

async function main() {
  const [email, given] = process.argv.slice(2);
  if (!email) {
    console.log("Usage: npm run reset-password -- <email> [new-password]");
    process.exit(1);
  }
  const password = given ?? crypto.randomBytes(6).toString("base64url");
  if (password.length < 8 && given) {
    console.error("Password needs at least 8 characters.");
    process.exit(1);
  }
  const { db, close } = await createDb();
  const rows = await db
    .update(users)
    .set({ passwordHash: await bcrypt.hash(password, 10) })
    .where(eq(users.email, email.trim().toLowerCase()))
    .returning({ name: users.name, role: users.role });
  await close();
  if (!rows.length) {
    console.error(`No login found for ${email}.`);
    process.exit(1);
  }
  console.log(`Password reset for ${rows[0]!.name} (${rows[0]!.role}).`);
  console.log(`New password: ${password}`);
  console.log("Ask them to change it in Settings → Your password after signing in.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
