-- User accounts, per-user study plans and the Study section (Dec 2026). Run ONCE against the LIVE
-- database, AFTER 2026-12-workspaces.sql and before deploying the code that uses it (README "Deploying"):
--
--   1. Stats -> Download backup.
--   2. npx prisma db execute --file prisma/sql/2026-12-workspaces.sql   (if not run yet)
--   3. npx prisma db execute --file prisma/sql/2026-12-users.sql        (DATABASE_URL = live)
--   4. npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
--      must report no difference (exit code 0).
--   5. npx tsx scripts/create-owner.ts <your email>    (asks for the password; links workspace "owner")
--   6. Deploy the code.
--
-- Additive for the code that's deployed now: new tables, and new columns that all have defaults the old
-- client never reads. The owner's Setting gets the plan the app has always run (scheduler, all tracks,
-- 111 days, 6 h weekdays / 12 h Sundays) and keeps the morning brief on.
--
-- The demo database is NOT migrated with this file: run `prisma db push` against it instead.
-- Generated with `prisma migrate diff` from the previous schema, plus the owner's plan.
--
-- All or nothing: if any statement fails, nothing is changed.
BEGIN;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'Workspace') THEN
    RAISE EXCEPTION 'Run 2026-12-workspaces.sql first: table "Workspace" is missing';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'User') THEN
    RAISE EXCEPTION 'Already migrated: table "User" exists';
  END IF;
END $$;

-- CreateEnum
CREATE TYPE "StudyMode" AS ENUM ('SCHEDULER', 'SELF_STUDY');

-- CreateEnum
CREATE TYPE "Source" AS ENUM ('PLAN', 'STUDY');

-- AlterTable
ALTER TABLE "Attempt" ADD COLUMN     "source" "Source" NOT NULL DEFAULT 'PLAN';

-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "source" "Source" NOT NULL DEFAULT 'PLAN';

-- AlterTable
ALTER TABLE "Setting" ADD COLUMN     "emailBrief" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "programDays" INTEGER NOT NULL DEFAULT 111,
ADD COLUMN     "studyMode" "StudyMode",
ADD COLUMN     "sundayMinutes" INTEGER NOT NULL DEFAULT 720,
ADD COLUMN     "tracks" "Track"[] DEFAULT ARRAY['DSA', 'HLD', 'LLD', 'WEBDEV', 'AI', 'CAREER']::"Track"[],
ADD COLUMN     "weekdayMinutes" INTEGER NOT NULL DEFAULT 360;

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "passwordHash" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimitEvent" (
    "id" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RateLimitEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_workspaceId_key" ON "User"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "RateLimitEvent_bucket_createdAt_idx" ON "RateLimitEvent"("bucket", "createdAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- The owner keeps the plan the app has always run, and the morning brief
UPDATE "Setting" SET "studyMode" = 'SCHEDULER', "emailBrief" = true WHERE "workspaceId" = 'owner';

COMMIT;
