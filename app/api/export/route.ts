import { backupFilename, exportBackup } from "@/lib/backup";
import { todayIST } from "@/lib/dates";
import { getScope, isDenied } from "@/lib/identity";
import { prisma } from "@/lib/prisma";

/**
 * Downloads the signed-in account's own data as one JSON file (Stats / Account → Download backup).
 * Accounts only: a demo has nothing worth backing up. The workspace comes from the session, never the request.
 */
export async function GET() {
  const scope = await getScope();
  if (isDenied(scope) || scope.kind !== "user") return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const backup = await exportBackup(prisma, scope.workspaceId);
  return new Response(JSON.stringify(backup), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${backupFilename(todayIST())}"`,
      "Cache-Control": "no-store",
    },
  });
}
