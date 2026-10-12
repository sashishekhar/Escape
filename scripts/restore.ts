/**
 * Restores a backup from Stats → Download backup (or the Sunday email) into an EMPTY database.
 *
 * Emergency use only, e.g. if the production database is lost:
 *   1. Create an empty Postgres database (a new Neon project works) and copy its connection string.
 *   2. DATABASE_URL="<new url>" npx prisma db push
 *   3. DATABASE_URL="<new url>" npx tsx scripts/restore.ts escape-backup-2026-10-18.json
 *   4. Check the app against it, then set it as DATABASE_URL in Vercel.
 *
 * Refuses to run if the target already has items or attempts, so it can't clobber live data.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../generated/prisma/client";
import { parseBackup, restoreBackup } from "../lib/backup";

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("Usage: npx tsx scripts/restore.ts <backup.json>");
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL to the (empty) database to restore into");

  const backup = parseBackup(JSON.parse(readFileSync(file, "utf8")));
  const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }) });
  try {
    const counts = await prisma.$transaction((tx) => restoreBackup(tx, backup), { timeout: 120_000 });
    console.log(`Restored backup from ${backup.exportedAt}:`, counts);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
