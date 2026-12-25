import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CLEARANCE_LEVELS, requireAuth, requireClearance } from "@/lib/rbac";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.MANAGER,
    "Downloading backup snapshots"
  );
  if (denied) return denied;

  const { id } = await context.params;
  const format = request.nextUrl.searchParams.get("format") || "json";

  const backup = await prisma.backupRecord.findUnique({ where: { id } });
  if (!backup) {
    return NextResponse.json({ error: "Backup not found." }, { status: 404 });
  }

  const targetPath =
    format === "xlsx"
      ? backup.storagePath.replace(/\.json$/i, ".xlsx")
      : backup.storagePath;

  if (!fs.existsSync(targetPath)) {
    return NextResponse.json({ error: "Backup file missing on disk." }, { status: 404 });
  }

  const buffer = fs.readFileSync(targetPath);
  const downloadName =
    format === "xlsx"
      ? backup.filename.replace(/\.json$/i, ".xlsx")
      : backup.filename;

  return new NextResponse(buffer, {
    headers: {
      "Content-Type":
        format === "xlsx"
          ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          : "application/json",
      "Content-Disposition": `attachment; filename="${downloadName}"`,
    },
  });
}
