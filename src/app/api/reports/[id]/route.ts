import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  canEditReport,
  CLEARANCE_LEVELS,
  requireAuth,
  requireClearance,
} from "@/lib/rbac";
import { calculateTatDays, STATUS_META } from "@/lib/tat";
import {
  formatIdentifier,
  formatNullableIdentifier,
  formatNullableTitleCase,
  formatTitleCase,
} from "@/lib/textFormat";
import type { ReportStatus } from "@/generated/prisma";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const reportId = Number(id);
  if (Number.isNaN(reportId)) {
    return NextResponse.json({ error: "Invalid report ID." }, { status: 400 });
  }

  const report = await prisma.surveyReport.findUnique({
    where: { id: reportId },
    include: {
      assignedToUser: {
        select: { id: true, fullName: true, username: true, roleTitle: true, clearanceLevel: true },
      },
      checklists: { orderBy: { sortOrder: "asc" } },
      notes: {
        orderBy: [{ isPinnedAlert: "desc" }, { createdAt: "desc" }],
        include: {
          author: {
            select: { id: true, fullName: true, username: true, roleTitle: true, clearanceLevel: true },
          },
        },
      },
      reminders: {
        orderBy: { dueAt: "asc" },
        include: {
          user: { select: { id: true, fullName: true, username: true } },
        },
      },
      auditLogs: {
        orderBy: { createdAt: "desc" },
        take: 60,
      },
    },
  });

  if (!report) {
    return NextResponse.json({ error: "Survey report not found." }, { status: 404 });
  }

  return NextResponse.json({
    report: {
      ...report,
      surveyFees: Number(report.surveyFees),
      tat: calculateTatDays({
        dateOfAssignment: report.dateOfAssignment,
        reportSubmitDate: report.reportSubmitDate,
        tatOverride: report.tatOverride,
      }),
    },
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const reportId = Number(id);
  if (Number.isNaN(reportId)) {
    return NextResponse.json({ error: "Invalid report ID." }, { status: 400 });
  }

  const existing = await prisma.surveyReport.findUnique({ where: { id: reportId } });
  if (!existing) {
    return NextResponse.json({ error: "Survey report not found." }, { status: 404 });
  }

  if (!canEditReport(auth.user, existing)) {
    return NextResponse.json(
      { error: "403 Forbidden: Level 1 & 2 users can only edit assigned or unassigned records." },
      { status: 403 }
    );
  }

  const body = await request.json();

  const nextAssignDate =
    body.dateOfAssignment !== undefined ? new Date(body.dateOfAssignment) : existing.dateOfAssignment;
  const nextSubmitDate =
    body.reportSubmitDate !== undefined
      ? body.reportSubmitDate
        ? new Date(body.reportSubmitDate)
        : null
      : existing.reportSubmitDate;
  const nextSurveyDate =
    body.dateOfSurvey !== undefined
      ? body.dateOfSurvey
        ? new Date(body.dateOfSurvey)
        : null
      : existing.dateOfSurvey;

  // Auto-populate reportSubmitDate when transitioning to COMPLETED if not explicitly provided
  const nextStatus: ReportStatus = (body.statusOfReport ?? existing.statusOfReport) as ReportStatus;
  let effectiveSubmitDate = nextSubmitDate;
  if (nextStatus === "COMPLETED" && !effectiveSubmitDate && body.reportSubmitDate === undefined) {
    effectiveSubmitDate = new Date();
  }

  const nextTatOverride =
    body.tatOverride !== undefined
      ? body.tatOverride === null || body.tatOverride === ""
        ? null
        : Number(body.tatOverride)
      : existing.tatOverride;

  const nextTat = calculateTatDays({
    dateOfAssignment: nextAssignDate,
    reportSubmitDate: effectiveSubmitDate,
    tatOverride: nextTatOverride,
  });

  const mergedCustomFields =
    body.customFields !== undefined
      ? { ...((existing.customFields as Record<string, unknown>) || {}), ...body.customFields }
      : existing.customFields;

  const updated = await prisma.surveyReport.update({
    where: { id: reportId },
    data: {
      ...(body.reportRefNumber !== undefined
        ? { reportRefNumber: formatIdentifier(String(body.reportRefNumber)) }
        : {}),
      ...(body.vehicleNo !== undefined
        ? { vehicleNo: formatIdentifier(String(body.vehicleNo)) }
        : {}),
      ...(body.insuredName !== undefined
        ? { insuredName: formatTitleCase(String(body.insuredName)) }
        : {}),
      ...(body.insuredPhoneNo !== undefined
        ? { insuredPhoneNo: body.insuredPhoneNo ? String(body.insuredPhoneNo).trim() : null }
        : {}),
      dateOfAssignment: nextAssignDate,
      ...(body.makeOfVehicle !== undefined
        ? { makeOfVehicle: formatTitleCase(String(body.makeOfVehicle)) }
        : {}),
      ...(body.garageName !== undefined
        ? { garageName: formatTitleCase(String(body.garageName)) }
        : {}),
      ...(body.claimNumber !== undefined
        ? { claimNumber: formatNullableIdentifier(body.claimNumber) }
        : {}),
      ...(body.insuranceCompany !== undefined
        ? { insuranceCompany: formatTitleCase(String(body.insuranceCompany)) }
        : {}),
      dateOfSurvey: nextSurveyDate,
      statusOfReport: nextStatus,
      tat: nextTat,
      tatOverride: nextTatOverride,
      ...(body.surveyFees !== undefined ? { surveyFees: Number(body.surveyFees || 0) } : {}),
      reportSubmitDate: effectiveSubmitDate,
      ...(body.additionalInfo !== undefined
        ? { additionalInfo: formatNullableTitleCase(body.additionalInfo) }
        : {}),
      ...(body.isUrgentFlag !== undefined ? { isUrgentFlag: Boolean(body.isUrgentFlag) } : {}),
      customFields: mergedCustomFields as never,
      ...(body.assignedToUserId !== undefined
        ? { assignedToUserId: body.assignedToUserId || null }
        : {}),
    },
    include: {
      assignedToUser: {
        select: { id: true, fullName: true, username: true, roleTitle: true, clearanceLevel: true },
      },
      checklists: { orderBy: { sortOrder: "asc" } },
    },
  });

  // Build crisp audit summaries
  const auditSummaries: string[] = [];
  if (body.statusOfReport && body.statusOfReport !== existing.statusOfReport) {
    const oldLabel = STATUS_META[existing.statusOfReport].label;
    const newLabel = STATUS_META[nextStatus].label;
    auditSummaries.push(`Status changed from ${oldLabel} to ${newLabel} by ${auth.user.fullName}`);
  }
  if (body.assignedToUserId !== undefined && body.assignedToUserId !== existing.assignedToUserId) {
    const assigneeName = updated.assignedToUser?.fullName || "Unassigned";
    auditSummaries.push(`Assigned to ${assigneeName} by ${auth.user.fullName}`);
    if (updated.assignedToUserId && updated.assignedToUserId !== auth.user.id) {
      await prisma.notification.create({
        data: {
          userId: updated.assignedToUserId,
          reportId: updated.id,
          type: "TASK_ASSIGNED",
          title: `Report Assigned: ${updated.reportRefNumber}`,
          message: `${auth.user.fullName} assigned ${updated.vehicleNo} (${updated.insuredName}) to you.`,
        },
      });
    }
  }
  if (auditSummaries.length === 0) {
    const changedKeys = Object.keys(body).filter((k) => k !== "customFields");
    auditSummaries.push(
      `Updated ${changedKeys.length > 0 ? changedKeys.join(", ") : "custom fields"} by ${auth.user.fullName}`
    );
  }

  await prisma.auditLog.create({
    data: {
      reportId: updated.id,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action:
        body.statusOfReport && body.statusOfReport !== existing.statusOfReport
          ? "STATUS_CHANGE"
          : "UPDATE",
      summary: auditSummaries.join("; "),
      changes: body as never,
    },
  });

  return NextResponse.json({
    report: {
      ...updated,
      surveyFees: Number(updated.surveyFees),
    },
  });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  // Level 1 & 2 strictly blocked from ANY deletion
  const softDenied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.MANAGER,
    "Deleting or archiving survey reports"
  );
  if (softDenied) return softDenied;

  const { id } = await context.params;
  const reportId = Number(id);
  if (Number.isNaN(reportId)) {
    return NextResponse.json({ error: "Invalid report ID." }, { status: 400 });
  }

  const mode = request.nextUrl.searchParams.get("mode") || "soft";
  if (mode === "hard") {
    const hardDenied = requireClearance(
      auth.user,
      CLEARANCE_LEVELS.SUPER_ADMIN,
      "Permanently purging survey reports"
    );
    if (hardDenied) return hardDenied;
  }

  let reason = "";
  try {
    const body = await request.json();
    reason = String(body?.reason || "").trim();
  } catch {
    reason = request.nextUrl.searchParams.get("reason")?.trim() || "";
  }

  if (!reason || reason.length < 3) {
    return NextResponse.json(
      { error: "A deletion reason (at least 3 characters) is required for audit compliance." },
      { status: 400 }
    );
  }

  const existing = await prisma.surveyReport.findUnique({ where: { id: reportId } });
  if (!existing) {
    return NextResponse.json({ error: "Survey report not found." }, { status: 404 });
  }

  if (mode === "hard") {
    await prisma.auditLog.create({
      data: {
        actorId: auth.user.id,
        actorName: auth.user.fullName,
        action: "HARD_DELETE",
        summary: `Permanently purged report ${existing.reportRefNumber} (${existing.vehicleNo})`,
        reason,
      },
    });
    await prisma.surveyReport.delete({ where: { id: reportId } });
    return NextResponse.json({ ok: true, mode: "hard" });
  }

  const archived = await prisma.surveyReport.update({
    where: { id: reportId },
    data: {
      deletedAt: new Date(),
      deletedById: auth.user.id,
      deleteReason: reason,
    },
  });

  await prisma.auditLog.create({
    data: {
      reportId: archived.id,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "SOFT_DELETE",
      summary: `Moved report ${archived.reportRefNumber} (${archived.vehicleNo}) to Trash`,
      reason,
    },
  });

  return NextResponse.json({ ok: true, mode: "soft", report: archived });
}
