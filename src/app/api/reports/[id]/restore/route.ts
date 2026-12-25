import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CLEARANCE_LEVELS, requireAuth, requireClearance } from "@/lib/rbac";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.SUPER_ADMIN,
    "Restoring archived survey reports"
  );
  if (denied) return denied;

  const { id } = await context.params;
  const reportId = Number(id);
  if (Number.isNaN(reportId)) {
    return NextResponse.json({ error: "Invalid report ID." }, { status: 400 });
  }

  const restored = await prisma.surveyReport.update({
    where: { id: reportId },
    data: {
      deletedAt: null,
      deletedById: null,
      deleteReason: null,
    },
  });

  await prisma.auditLog.create({
    data: {
      reportId: restored.id,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "RESTORE",
      summary: `Restored report ${restored.reportRefNumber} from Trash by ${auth.user.fullName}`,
    },
  });

  return NextResponse.json({ report: { ...restored, surveyFees: Number(restored.surveyFees) } });
}
