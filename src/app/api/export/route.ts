import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { calculateTatDays, STATUS_META } from "@/lib/tat";

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => ({}));
  const reportIds = Array.isArray(body.reportIds) ? (body.reportIds as number[]) : null;
  const formatType = body.format === "csv" ? "csv" : "xlsx";

  const [reports, customFields] = await Promise.all([
    prisma.surveyReport.findMany({
      where: {
        deletedAt: null,
        ...(reportIds && reportIds.length > 0 ? { id: { in: reportIds } } : {}),
      },
      include: {
        assignedToUser: { select: { fullName: true } },
      },
      orderBy: [{ dateOfAssignment: "desc" }, { id: "desc" }],
    }),
    prisma.customFieldDefinition.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);

  const rows = reports.map((r) => {
    const cf = (r.customFields as Record<string, unknown>) || {};
    const customCols: Record<string, unknown> = {};
    for (const def of customFields) {
      customCols[def.label] = cf[def.key] ?? "";
    }
    const tat = calculateTatDays({
      dateOfAssignment: r.dateOfAssignment,
      reportSubmitDate: r.reportSubmitDate,
      tatOverride: r.tatOverride,
    });
    return {
      "Report Ref #": r.reportRefNumber,
      "Vehicle No": r.vehicleNo,
      "Insured Name": r.insuredName,
      "Insured Phone": r.insuredPhoneNo ?? "",
      "Date of Assignment": r.dateOfAssignment.toISOString().slice(0, 10),
      "Make of Vehicle": r.makeOfVehicle,
      "Garage Name": r.garageName,
      "Claim Number": r.claimNumber ?? "",
      "Insurance Company": r.insuranceCompany,
      "Date of Survey": r.dateOfSurvey ? r.dateOfSurvey.toISOString().slice(0, 10) : "",
      Status: STATUS_META[r.statusOfReport].label,
      "TAT (Days)": tat,
      "Survey Fees (INR)": Number(r.surveyFees),
      "Report Submit Date": r.reportSubmitDate ? r.reportSubmitDate.toISOString().slice(0, 10) : "",
      "Assigned Surveyor": r.assignedToUser?.fullName ?? "Unassigned",
      "Urgent Flag": r.isUrgentFlag ? "URGENT" : "",
      "Additional Info": r.additionalInfo ?? "",
      ...customCols,
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, "SurveyReports");

  if (formatType === "csv") {
    const csv = XLSX.utils.sheet_to_csv(ws);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="survey-reports-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  }

  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="survey-reports-${new Date().toISOString().slice(0, 10)}.xlsx"`,
    },
  });
}
