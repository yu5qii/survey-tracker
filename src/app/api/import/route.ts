import { NextRequest, NextResponse } from "next/server";
import { addDays } from "date-fns";
import { prisma } from "@/lib/prisma";
import { CLEARANCE_LEVELS, requireAuth, requireClearance } from "@/lib/rbac";
import { calculateTatDays } from "@/lib/tat";
import {
  formatIdentifier,
  formatNullableIdentifier,
  formatNullableTitleCase,
  formatTitleCase,
} from "@/lib/textFormat";
import type { ReportStatus } from "@/generated/prisma";

function parseFlexibleDate(val: unknown): Date | null {
  if (!val) return null;
  if (typeof val === "number") {
    // Excel serial date number
    const epoch = new Date(Date.UTC(1899, 11, 30));
    return new Date(epoch.getTime() + val * 86400000);
  }
  const d = new Date(String(val));
  return Number.isNaN(d.getTime()) ? null : d;
}

function normalizeStatus(val: unknown): ReportStatus {
  const s = String(val || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (s === "COMPLETED" || s === "DONE" || s === "SUBMITTED") return "COMPLETED";
  if (s === "IN_PROGRESS" || s === "PROGRESS" || s === "WIP") return "IN_PROGRESS";
  if (s === "SURVEY_DONE" || s === "INSPECTED") return "SURVEY_DONE";
  if (s === "ON_HOLD" || s === "HOLD") return "ON_HOLD";
  return "PENDING";
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.DATA_ENTRY,
    "Importing Excel/CSV survey records"
  );
  if (denied) return denied;

  const body = await request.json();
  const rows = (body.rows || []) as Record<string, unknown>[];
  const mapping = (body.mapping || {}) as Record<string, string>;

  if (!Array.isArray(rows) || rows.length === 0) {
    return NextResponse.json({ error: "No rows provided for import." }, { status: 400 });
  }

  let createdCount = 0;
  let updatedCount = 0;
  const errors: string[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const getVal = (targetField: string) => {
      const sourceCol = Object.keys(mapping).find((src) => mapping[src] === targetField);
      return sourceCol ? row[sourceCol] : undefined;
    };

    const ref = formatIdentifier(String(getVal("reportRefNumber") || ""));
    const vehicleNo = formatIdentifier(String(getVal("vehicleNo") || ""));
    const insuredName = formatTitleCase(String(getVal("insuredName") || ""));
    if (!ref || !vehicleNo || !insuredName) {
      errors.push(`Row ${i + 1}: Missing Report Ref #, Vehicle No, or Insured Name.`);
      continue;
    }

    const assignDate = parseFlexibleDate(getVal("dateOfAssignment")) || new Date();
    const surveyDate = parseFlexibleDate(getVal("dateOfSurvey"));
    const submitDate = parseFlexibleDate(getVal("reportSubmitDate"));
    const status = normalizeStatus(getVal("statusOfReport"));
    const tat = calculateTatDays({
      dateOfAssignment: assignDate,
      reportSubmitDate: submitDate,
    });

    const customFields: Record<string, unknown> = {};
    for (const [srcCol, target] of Object.entries(mapping)) {
      if (target.startsWith("custom:")) {
        const key = target.replace("custom:", "");
        if (row[srcCol] !== undefined && row[srcCol] !== "") {
          customFields[key] =
            typeof row[srcCol] === "string"
              ? formatTitleCase(String(row[srcCol]))
              : row[srcCol];
        }
      }
    }

    const data = {
      vehicleNo,
      insuredName,
      insuredPhoneNo: getVal("insuredPhoneNo") ? String(getVal("insuredPhoneNo")).trim() : null,
      dateOfAssignment: assignDate,
      makeOfVehicle: formatTitleCase(String(getVal("makeOfVehicle") || "Unknown")),
      garageName: formatTitleCase(String(getVal("garageName") || "TBD")),
      claimNumber: formatNullableIdentifier(getVal("claimNumber")),
      insuranceCompany: formatTitleCase(String(getVal("insuranceCompany") || "General Insurance")),
      dateOfSurvey: surveyDate,
      statusOfReport: status,
      tat,
      surveyFees: Number(String(getVal("surveyFees") || "0").replace(/[^0-9.-]/g, "")) || 0,
      reportSubmitDate: submitDate,
      additionalInfo: formatNullableTitleCase(getVal("additionalInfo")),
      customFields: customFields as never,
    };

    const existing = await prisma.surveyReport.findUnique({ where: { reportRefNumber: ref } });
    if (existing) {
      await prisma.surveyReport.update({
        where: { reportRefNumber: ref },
        data: {
          ...data,
          customFields: {
            ...((existing.customFields as Record<string, unknown>) || {}),
            ...customFields,
          } as never,
        },
      });
      updatedCount++;
    } else {
      await prisma.surveyReport.create({
        data: {
          reportRefNumber: ref,
          ...data,
          assignedToUserId: auth.user.id,
          checklists: {
            create: [
              { title: "Photos Uploaded", completed: status !== "PENDING", sortOrder: 1, dueDate: addDays(assignDate, 2) },
              { title: "Estimate Received", completed: ["SURVEY_DONE", "COMPLETED"].includes(status), sortOrder: 2, dueDate: addDays(assignDate, 4) },
              { title: "Final Report Drafted", completed: status === "COMPLETED", sortOrder: 3, dueDate: addDays(assignDate, 7) },
            ],
          },
        },
      });
      createdCount++;
    }
  }

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "IMPORT",
      summary: `Imported Excel/CSV batch: ${createdCount} created, ${updatedCount} updated (${errors.length} skipped)`,
    },
  });

  return NextResponse.json({ createdCount, updatedCount, errors });
}
