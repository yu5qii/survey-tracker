import { NextRequest, NextResponse } from "next/server";
import { addDays } from "date-fns";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireClearance, CLEARANCE_LEVELS } from "@/lib/rbac";
import { calculateTatDays, DEFAULT_SLA_THRESHOLDS, evaluateSlaSeverity } from "@/lib/tat";
import {
  formatIdentifier,
  formatNullableIdentifier,
  formatNullableTitleCase,
  formatTitleCase,
} from "@/lib/textFormat";
import type { Prisma, ReportStatus } from "@/generated/prisma";

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { searchParams } = request.nextUrl;
  const archived = searchParams.get("archived") === "true";
  const search = searchParams.get("search")?.trim() || "";
  const status = searchParams.get("status") || "";
  const insuranceCompany = searchParams.get("insuranceCompany") || "";
  const garageName = searchParams.get("garageName") || "";
  const assignedToUserId = searchParams.get("assignedToUserId") || "";
  const myTasks = searchParams.get("myTasks") === "true";

  if (archived) {
    const denied = requireClearance(
      auth.user,
      CLEARANCE_LEVELS.MANAGER,
      "Viewing archived/deleted reports"
    );
    if (denied) return denied;
  }

  const slaSetting = await prisma.systemSetting.findUnique({
    where: { key: "sla_thresholds" },
  });
  const thresholds =
    (slaSetting?.value as { amberDays: number; redDays: number } | null) ||
    DEFAULT_SLA_THRESHOLDS;

  const where: Prisma.SurveyReportWhereInput = {
    deletedAt: archived ? { not: null } : null,
  };

  if (status && status !== "ALL") {
    where.statusOfReport = status as ReportStatus;
  }
  if (insuranceCompany && insuranceCompany !== "ALL") {
    where.insuranceCompany = insuranceCompany;
  }
  if (garageName && garageName !== "ALL") {
    where.garageName = garageName;
  }
  if (myTasks) {
    where.assignedToUserId = auth.user.id;
  } else if (assignedToUserId && assignedToUserId !== "ALL") {
    where.assignedToUserId = assignedToUserId === "UNASSIGNED" ? null : assignedToUserId;
  }

  if (search) {
    where.OR = [
      { reportRefNumber: { contains: search, mode: "insensitive" } },
      { vehicleNo: { contains: search, mode: "insensitive" } },
      { insuredName: { contains: search, mode: "insensitive" } },
      { insuredPhoneNo: { contains: search, mode: "insensitive" } },
      { makeOfVehicle: { contains: search, mode: "insensitive" } },
      { garageName: { contains: search, mode: "insensitive" } },
      { claimNumber: { contains: search, mode: "insensitive" } },
      { insuranceCompany: { contains: search, mode: "insensitive" } },
      { additionalInfo: { contains: search, mode: "insensitive" } },
    ];
  }

  const reports = await prisma.surveyReport.findMany({
    where,
    orderBy: [{ dateOfAssignment: "desc" }, { id: "desc" }],
    include: {
      assignedToUser: {
        select: {
          id: true,
          fullName: true,
          username: true,
          roleTitle: true,
          clearanceLevel: true,
        },
      },
      checklists: {
        orderBy: { sortOrder: "asc" },
      },
      _count: {
        select: { notes: true, reminders: true },
      },
    },
  });

  const enriched = reports.map((r) => {
    const computedTat = calculateTatDays({
      dateOfAssignment: r.dateOfAssignment,
      reportSubmitDate: r.reportSubmitDate,
      tatOverride: r.tatOverride,
    });
    return {
      ...r,
      surveyFees: Number(r.surveyFees),
      tat: computedTat,
      slaSeverity: evaluateSlaSeverity(computedTat, r.statusOfReport, thresholds),
    };
  });

  return NextResponse.json({ reports: enriched, thresholds });
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.DATA_ENTRY,
    "Creating survey reports"
  );
  if (denied) return denied;

  try {
    const body = await request.json();
    const {
      reportRefNumber,
      vehicleNo,
      insuredName,
      insuredPhoneNo,
      dateOfAssignment,
      makeOfVehicle,
      garageName,
      claimNumber,
      insuranceCompany,
      dateOfSurvey,
      statusOfReport,
      tatOverride,
      surveyFees,
      reportSubmitDate,
      additionalInfo,
      isUrgentFlag,
      customFields,
      assignedToUserId,
    } = body;

    if (!reportRefNumber || !vehicleNo || !insuredName || !makeOfVehicle || !garageName || !insuranceCompany) {
      return NextResponse.json(
        {
          error:
            "Required fields: reportRefNumber, vehicleNo, insuredName, makeOfVehicle, garageName, insuranceCompany.",
        },
        { status: 400 }
      );
    }

    const assignDate = dateOfAssignment ? new Date(dateOfAssignment) : new Date();
    const submitDate = reportSubmitDate ? new Date(reportSubmitDate) : null;
    const surveyDate = dateOfSurvey ? new Date(dateOfSurvey) : null;
    const tat = calculateTatDays({
      dateOfAssignment: assignDate,
      reportSubmitDate: submitDate,
      tatOverride: tatOverride !== undefined && tatOverride !== null && tatOverride !== "" ? Number(tatOverride) : null,
    });

    const created = await prisma.surveyReport.create({
      data: {
        reportRefNumber: formatIdentifier(String(reportRefNumber)),
        vehicleNo: formatIdentifier(String(vehicleNo)),
        insuredName: formatTitleCase(String(insuredName)),
        insuredPhoneNo: insuredPhoneNo ? String(insuredPhoneNo).trim() : null,
        dateOfAssignment: assignDate,
        makeOfVehicle: formatTitleCase(String(makeOfVehicle)),
        garageName: formatTitleCase(String(garageName)),
        claimNumber: formatNullableIdentifier(claimNumber),
        insuranceCompany: formatTitleCase(String(insuranceCompany)),
        dateOfSurvey: surveyDate,
        statusOfReport: (statusOfReport || "PENDING") as ReportStatus,
        tat,
        tatOverride:
          tatOverride !== undefined && tatOverride !== null && tatOverride !== ""
            ? Number(tatOverride)
            : null,
        surveyFees: Number(surveyFees || 0),
        reportSubmitDate: submitDate,
        additionalInfo: formatNullableTitleCase(additionalInfo),
        isUrgentFlag: Boolean(isUrgentFlag),
        customFields: (customFields || {}) as never,
        assignedToUserId: assignedToUserId || auth.user.id,
        checklists: {
          create: [
            { title: "Photos Uploaded", completed: false, sortOrder: 1, dueDate: addDays(assignDate, 2) },
            { title: "Estimate Received", completed: false, sortOrder: 2, dueDate: addDays(assignDate, 4) },
            { title: "Final Report Drafted", completed: false, sortOrder: 3, dueDate: addDays(assignDate, 7) },
          ],
        },
      },
      include: {
        assignedToUser: {
          select: { id: true, fullName: true, username: true, roleTitle: true, clearanceLevel: true },
        },
        checklists: { orderBy: { sortOrder: "asc" } },
      },
    });

    await prisma.auditLog.create({
      data: {
        reportId: created.id,
        actorId: auth.user.id,
        actorName: auth.user.fullName,
        action: "CREATE",
        summary: `Created survey report ${created.reportRefNumber} (${created.vehicleNo})`,
      },
    });

    if (created.assignedToUserId && created.assignedToUserId !== auth.user.id) {
      await prisma.notification.create({
        data: {
          userId: created.assignedToUserId,
          reportId: created.id,
          type: "TASK_ASSIGNED",
          title: `New Survey Assigned: ${created.reportRefNumber}`,
          message: `${auth.user.fullName} assigned ${created.vehicleNo} (${created.makeOfVehicle}) at ${created.garageName} to you.`,
        },
      });
    }

    return NextResponse.json(
      {
        report: {
          ...created,
          surveyFees: Number(created.surveyFees),
        },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create report.";
    const status = message.includes("Unique constraint") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
