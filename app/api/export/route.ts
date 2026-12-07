import { backupFilename, exportBackup } from "@/lib/backup";
import { todayIST } from "@/lib/dates";
import { getScope, isDenied } from "@/lib/identity";
import { prisma } from "@/lib/prisma";
import { OWNER_WORKSPACE_ID } from "@/lib/workspace";

/**
 * Downloads the owner's data as one JSON file (Stats → Download backup). Restore with scripts/restore.ts.
 * Owner only: a demo has nothing worth backing up, and this reads the live database.
 */
export async function GET() {
  const scope = await getScope();
  if (isDenied(scope) || scope.kind !== "owner") return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const backup = await exportBackup(prisma, OWNER_WORKSPACE_ID);
  return new Response(JSON.stringify(backup), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${backupFilename(todayIST())}"`,
      "Cache-Control": "no-store",
    },
  });
}
