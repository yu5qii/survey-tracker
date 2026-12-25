import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CLEARANCE_LEVELS, requireAuth, requireClearance } from "@/lib/rbac";
import { createBackupSnapshot } from "@/lib/backup";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.MANAGER,
    "Viewing backup history"
  );
  if (denied) return denied;

  const backups = await prisma.backupRecord.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      createdBy: { select: { id: true, fullName: true, email: true } },
    },
  });

  return NextResponse.json({ backups });
}

export async function POST() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.MANAGER,
    "Creating manual backups"
  );
  if (denied) return denied;

  const backup = await createBackupSnapshot({
    triggerType: "MANUAL",
    createdById: auth.user.id,
    createdByName: auth.user.fullName,
  });

  return NextResponse.json({ backup }, { status: 201 });
}
