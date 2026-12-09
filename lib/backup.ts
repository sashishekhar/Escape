import { z } from "zod";
import type { Prisma, PrismaClient } from "../generated/prisma/client";

/**
 * Whole-database backup as one JSON file (roadmap-v1 §0.2). Used by `/api/export`, the Sunday
 * backup email and `scripts/restore.ts`. Kept free of `@/` imports so the restore script runs under tsx.
 */

export const BACKUP_VERSION = 1;

type Db = Pick<PrismaClient, "item" | "attempt" | "review" | "setting">;

/** One workspace's rows (an account's own; the export route passes the caller's workspace). */
export async function exportBackup(db: Db, workspaceId: string, now = new Date()) {
  const where = { workspaceId };
  const [items, attempts, reviews, settings] = await Promise.all([
    db.item.findMany({ where, orderBy: { createdAt: "asc" } }),
    db.attempt.findMany({ where, orderBy: { createdAt: "asc" } }),
    db.review.findMany({ where, orderBy: { createdAt: "asc" } }),
    db.setting.findMany({ where }),
  ]);
  return { app: "escape" as const, version: BACKUP_VERSION, exportedAt: now.toISOString(), items, attempts, reviews, settings };
}

const rows = z.array(z.record(z.string(), z.unknown()));
const backupSchema = z.object({
  app: z.literal("escape"),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string(),
  items: rows,
  attempts: rows,
  reviews: rows,
  settings: rows,
});

export type Backup = z.infer<typeof backupSchema>;

export function backupFilename(date: string): string {
  return `escape-backup-${date}.json`;
}

/** Validates a parsed backup file; throws a readable message for anything that isn't one. */
export function parseBackup(json: unknown): Backup {
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`Not an Escape v${BACKUP_VERSION} backup (${issue.path.join(".") || "root"}: ${issue.message})`);
  }
  return parsed.data;
}

type TxDb = Pick<Prisma.TransactionClient, "item" | "attempt" | "review" | "setting" | "workspace" | "$executeRaw">;

/**
 * Writes a backup into an empty database. Items go in first without their `afterId` links
 * (they point at each other), then the links, then reviews, attempts (which reference reviews) and settings.
 * Dates arrive as ISO strings, which Prisma accepts for DateTime columns.
 * Backups from before workspaces (Dec 2026) have no workspaceId: their rows take the column default, "owner".
 */
export async function restoreBackup(db: TxDb, backup: Backup): Promise<Record<string, number>> {
  const [items, attempts] = await Promise.all([db.item.count(), db.attempt.count()]);
  if (items || attempts) throw new Error(`Target database isn't empty (${items} items, ${attempts} attempts). Restore into an empty database.`);

  // Every row belongs to a workspace; a backup holds one account's rows (old backups: the owner's)
  const workspaceIds = new Set(
    [...backup.items, ...backup.attempts, ...backup.reviews, ...backup.settings].map((r) => (r.workspaceId as string | undefined) ?? "owner")
  );
  for (const id of workspaceIds) await db.workspace.upsert({ where: { id }, create: { id }, update: {} });

  const links = backup.items.filter((i) => i.afterId).map((i) => ({ id: i.id as string, afterId: i.afterId as string }));
  await db.item.createMany({ data: backup.items.map((i) => ({ ...i, afterId: null })) as Prisma.ItemCreateManyInput[] });
  for (const { id, afterId } of links) await db.item.update({ where: { id }, data: { afterId } });
  await db.review.createMany({ data: backup.reviews as Prisma.ReviewCreateManyInput[] });
  await db.attempt.createMany({ data: backup.attempts as Prisma.AttemptCreateManyInput[] });
  await db.setting.createMany({ data: backup.settings as Prisma.SettingCreateManyInput[] });
  // Settings keep their ids: move the id sequence past them so a later insert can't collide
  await db.$executeRaw`SELECT setval(pg_get_serial_sequence('"Setting"', 'id'), GREATEST((SELECT COALESCE(MAX("id"), 0) FROM "Setting"), 1))`;

  return { items: backup.items.length, attempts: backup.attempts.length, reviews: backup.reviews.length, settings: backup.settings.length };
}
