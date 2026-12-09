import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@/generated/prisma/client";
import { demoEnabled } from "./identity-rule";

export { demoEnabled };

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient; demoPrisma?: PrismaClient };

function createClient(connectionString: string | undefined) {
  return new PrismaClient({ adapter: new PrismaNeon({ connectionString }) });
}

/**
 * The live database: every account's study data. App code reaches it through lib/identity.ts (scoped to the
 * caller's workspace); accounts code (lib/accounts.ts), the morning cron and the backup export use it directly.
 */
// Singleton: avoids exhausting connections on hot reload and in serverless instances
export const prisma = globalForPrisma.prisma ?? createClient(process.env.DATABASE_URL);

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

/**
 * The separate demo database (DEMO_DATABASE_URL): visitors' temporary workspaces and demo sessions.
 * A different database from the owner's, so no demo code path can read or delete the owner's data.
 * Refuses to run if it points at the live database.
 */
export function getDemoPrisma(): PrismaClient {
  if (!demoEnabled()) throw new Error("Demo is disabled: DEMO_DATABASE_URL must be set to a database other than DATABASE_URL");
  globalForPrisma.demoPrisma ??= createClient(process.env.DEMO_DATABASE_URL);
  return globalForPrisma.demoPrisma;
}
