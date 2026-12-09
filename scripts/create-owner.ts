/**
 * Creates the account for the original owner's workspace ("owner"), so the existing study history
 * belongs to a normal email + password login. Run ONCE against the live database, after
 * prisma/sql/2026-12-users.sql and before deploying the code that uses accounts:
 *
 *   npx tsx scripts/create-owner.ts you@example.com ["Your name"]
 *
 * Asks for the password (not echoed). The email is only ever passed on the command line, never stored
 * in the repository. Refuses if the owner's account already exists.
 */
import "dotenv/config";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../generated/prisma/client";
import { createOwnerAccount } from "../lib/accounts";
import { PASSWORD_MIN } from "../lib/password";
import { promptSecret } from "./prompt";

async function main() {
  const [email, name] = process.argv.slice(2);
  if (!email || !email.includes("@")) throw new Error('Usage: npx tsx scripts/create-owner.ts <email> ["name"]');
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL to the live database");

  const password = await promptSecret(`Password for ${email} (at least ${PASSWORD_MIN} characters): `);
  const again = await promptSecret("Same password again: ");
  if (password !== again) throw new Error("The passwords don't match");

  const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }) });
  try {
    await createOwnerAccount(prisma, { email, password, name });
    console.log(`Done: ${email} now logs in to the "owner" workspace.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
