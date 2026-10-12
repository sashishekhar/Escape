import { backupFilename, exportBackup } from "@/lib/backup";
import { todayIST } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { hasSession } from "@/lib/session";

/** Downloads the whole database as one JSON file (Stats → Download backup). Restore with scripts/restore.ts. */
export async function GET() {
  if (!(await hasSession())) return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const backup = await exportBackup(prisma);
  return new Response(JSON.stringify(backup), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${backupFilename(todayIST())}"`,
      "Cache-Control": "no-store",
    },
  });
}
