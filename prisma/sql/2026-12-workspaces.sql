-- Workspace ownership + demo sessions (Dec 2026). Run ONCE against the LIVE database, before deploying
-- the code that uses it (see DEMO.md, "Deploying"):
--
--   1. Stats -> Download backup.
--   2. npx prisma db execute --file prisma/sql/2026-12-workspaces.sql      (DATABASE_URL = live)
--   3. npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
--      must report no difference (exit code 0).
--   4. Deploy the code.
--
-- Additive for the code that's deployed now: every new column defaults to 'owner', the old client never
-- reads them, and the only dropped thing it relied on is the unique index on Item.key, which only the
-- seed script used (don't run the OLD seed after this).
--
-- The demo database is NOT migrated with this file: it starts empty, so `prisma db push` creates it.
-- Generated with `prisma migrate diff` from the previous schema, plus the owner row and the sequence fix.
--
-- All or nothing: if any statement fails, nothing is changed.
BEGIN;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'Workspace') THEN
    RAISE EXCEPTION 'Already migrated: table "Workspace" exists';
  END IF;
END $$;

-- CreateEnum
CREATE TYPE "DemoStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'REVOKED');

-- DropForeignKey
ALTER TABLE "Attempt" DROP CONSTRAINT "Attempt_itemId_fkey";

-- DropForeignKey
ALTER TABLE "Review" DROP CONSTRAINT "Review_itemId_fkey";

-- DropIndex
DROP INDEX "Item_key_key";

-- DropIndex
DROP INDEX "Item_track_status_order_idx";

-- DropIndex
DROP INDEX "Attempt_doneOn_idx";

-- DropIndex
DROP INDEX "Review_status_dueOn_idx";

-- AlterTable
ALTER TABLE "Item" ADD COLUMN     "workspaceId" TEXT NOT NULL DEFAULT 'owner';

-- AlterTable
ALTER TABLE "Attempt" ADD COLUMN     "workspaceId" TEXT NOT NULL DEFAULT 'owner';

-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "workspaceId" TEXT NOT NULL DEFAULT 'owner';

-- AlterTable
CREATE SEQUENCE setting_id_seq;
ALTER TABLE "Setting" ADD COLUMN     "workspaceId" TEXT NOT NULL DEFAULT 'owner',
ALTER COLUMN "id" SET DEFAULT nextval('setting_id_seq');
ALTER SEQUENCE setting_id_seq OWNED BY "Setting"."id";
-- The existing row is id 1: start the sequence after it, or the next insert would collide
SELECT setval('setting_id_seq', GREATEST((SELECT COALESCE(MAX("id"), 0) FROM "Setting"), 1));

-- CreateTable
CREATE TABLE "Workspace" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

-- The live database's single workspace. Must exist before the foreign keys below: every existing
-- row already has workspaceId 'owner' from the column default.
INSERT INTO "Workspace" ("id") VALUES ('owner');

-- CreateTable
CREATE TABLE "DemoSession" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT,
    "workspaceId" TEXT,
    "status" "DemoStatus" NOT NULL DEFAULT 'ACTIVE',
    "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "cleanedAt" TIMESTAMP(3),

    CONSTRAINT "DemoSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DemoSession_tokenHash_key" ON "DemoSession"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "DemoSession_workspaceId_key" ON "DemoSession"("workspaceId");

-- CreateIndex
CREATE INDEX "DemoSession_status_expiresAt_idx" ON "DemoSession"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "DemoSession_ipHash_createdAt_idx" ON "DemoSession"("ipHash", "createdAt");

-- CreateIndex
CREATE INDEX "DemoSession_cleanedAt_idx" ON "DemoSession"("cleanedAt");

-- CreateIndex
CREATE INDEX "Item_workspaceId_track_status_order_idx" ON "Item"("workspaceId", "track", "status", "order");

-- CreateIndex
CREATE UNIQUE INDEX "Item_workspaceId_key_key" ON "Item"("workspaceId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "Item_id_workspaceId_key" ON "Item"("id", "workspaceId");

-- CreateIndex
CREATE INDEX "Attempt_workspaceId_doneOn_idx" ON "Attempt"("workspaceId", "doneOn");

-- CreateIndex
CREATE INDEX "Review_workspaceId_status_dueOn_idx" ON "Review"("workspaceId", "status", "dueOn");

-- CreateIndex
CREATE UNIQUE INDEX "Setting_workspaceId_key" ON "Setting"("workspaceId");

-- AddForeignKey
ALTER TABLE "DemoSession" ADD CONSTRAINT "DemoSession_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_itemId_workspaceId_fkey" FOREIGN KEY ("itemId", "workspaceId") REFERENCES "Item"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_itemId_workspaceId_fkey" FOREIGN KEY ("itemId", "workspaceId") REFERENCES "Item"("id", "workspaceId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Setting" ADD CONSTRAINT "Setting_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
