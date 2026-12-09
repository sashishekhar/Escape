/**
 * Sets a new password for an account (there's no reset email) and signs it out everywhere:
 *
 *   npx tsx scripts/reset-password.ts someone@example.com
 *
 * Asks for the new password (not echoed). DATABASE_URL must point at the live database.
 */
import "dotenv/config";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../generated/prisma/client";
import { setPassword } from "../lib/accounts";
import { PASSWORD_MIN } from "../lib/password";
import { promptSecret } from "./prompt";

async function main() {
  const email = process.argv[2];
  if (!email || !email.includes("@")) throw new Error("Usage: npx tsx scripts/reset-password.ts <email>");
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL to the live database");

  const password = await promptSecret(`New password for ${email} (at least ${PASSWORD_MIN} characters): `);
  const again = await promptSecret("Same password again: ");
  if (password !== again) throw new Error("The passwords don't match");

  const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }) });
  try {
    await setPassword(prisma, { email, password });
    console.log(`Done: ${email} has a new password and was signed out everywhere.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
