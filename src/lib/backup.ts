import fs from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import { format } from "date-fns";
import { ensureDatabaseReady, prisma } from "./prisma";
import type { ReportStatus } from "@/generated/prisma";

const BACKUP_DIR = path.resolve(process.cwd(), "prisma", "backups");

export function getBackupDirectory() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  return BACKUP_DIR;
}

export async function createBackupSnapshot(params: {
  triggerType: "MANUAL" | "SCHEDULED";
  createdById?: string | null;
  createdByName?: string;
}) {
  await ensureDatabaseReady();
  const dir = getBackupDirectory();
  const stamp = format(new Date(), "yyyyMMdd-HHmmss");
  const baseName = `surveyops-backup-${stamp}`;

  const [reports, customFields, notes, reminders, users] = await Promise.all([
    prisma.surveyReport.findMany({
      include: { checklists: true, assignedToUser: { select: { id: true, fullName: true, email: true } } },
      orderBy: { id: "asc" },
    }),
    prisma.customFieldDefinition.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.note.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.reminder.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.user.findMany({
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        roleTitle: true,
        clearanceLevel: true,
      },
    }),
  ]);

  // 1. Write full JSON snapshot for lossless point-in-time restoration
  const jsonFilename = `${baseName}.json`;
  const jsonPath = path.join(dir, jsonFilename);
  const payload = {
    version: "1.0",
    exportedAt: new Date().toISOString(),
    reports,
    customFields,
    notes,
    reminders,
    users,
  };
  const jsonStr = JSON.stringify(payload, null, 2);
  fs.writeFileSync(jsonPath, jsonStr, "utf-8");

  // 2. Also generate companion XLSX workbook for Excel archival
  const xlsxFilename = `${baseName}.xlsx`;
  const xlsxPath = path.join(dir, xlsxFilename);
  const rows = reports.map((r) => {
    const cf = (r.customFields as Record<string, unknown>) || {};
    const flatCustom: Record<string, unknown> = {};
    for (const def of customFields) {
      flatCustom[def.label] = cf[def.key] ?? "";
    }
    return {
      ID: r.id,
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
      Status: r.statusOfReport,
      "TAT (Days)": r.tat,
      "Survey Fees": Number(r.surveyFees),
      "Report Submit Date": r.reportSubmitDate ? r.reportSubmitDate.toISOString().slice(0, 10) : "",
      "Assigned To": r.assignedToUser?.fullName ?? "",
      "Urgent Flag": r.isUrgentFlag ? "YES" : "NO",
      "Additional Info": r.additionalInfo ?? "",
      "Archived At": r.deletedAt ? r.deletedAt.toISOString() : "",
      ...flatCustom,
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, "SurveyReports");
  const xlsxBuf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  fs.writeFileSync(xlsxPath, xlsxBuf);

  const record = await prisma.backupRecord.create({
    data: {
      filename: jsonFilename,
      format: "JSON_XLSX",
      triggerType: params.triggerType,
      recordCount: reports.length,
      fileSizeBytes: Buffer.byteLength(jsonStr, "utf-8") + xlsxBuf.byteLength,
      storagePath: jsonPath,
      createdById: params.createdById ?? null,
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: params.createdById ?? null,
      actorName: params.createdByName || "System Scheduler",
      action: "BACKUP_CREATED",
      summary: `Created ${params.triggerType.toLowerCase()} backup ${jsonFilename} (${reports.length} reports)`,
    },
  });

  return record;
}

export async function restoreFromBackup(backupId: string, actorId: string, actorName: string) {
  await ensureDatabaseReady();
  const backup = await prisma.backupRecord.findUnique({ where: { id: backupId } });
  if (!backup) throw new Error("Backup record not found.");

  if (!fs.existsSync(backup.storagePath)) {
    throw new Error("Backup snapshot file is missing from disk.");
  }

  const raw = JSON.parse(fs.readFileSync(backup.storagePath, "utf-8")) as {
    reports: Array<{
      reportRefNumber: string;
      vehicleNo: string;
      insuredName: string;
      insuredPhoneNo?: string | null;
      dateOfAssignment: string;
      makeOfVehicle: string;
      garageName: string;
      claimNumber?: string | null;
      insuranceCompany: string;
      dateOfSurvey?: string | null;
      statusOfReport: ReportStatus;
      tat: number;
      tatOverride?: number | null;
      surveyFees: string | number;
      reportSubmitDate?: string | null;
      additionalInfo?: string | null;
      isUrgentFlag?: boolean;
      customFields?: Record<string, unknown>;
      assignedToUserId?: string | null;
      deletedAt?: string | null;
      deleteReason?: string | null;
    }>;
    customFields?: Array<{
      key: string;
      label: string;
      fieldType: "TEXT" | "NUMBER" | "CURRENCY" | "DATE" | "DROPDOWN" | "CHECKBOX";
      options: unknown;
      isRequired: boolean;
      showInGrid: boolean;
      sortOrder: number;
    }>;
  };

  // Restore custom field definitions first
  if (Array.isArray(raw.customFields)) {
    for (const def of raw.customFields) {
      await prisma.customFieldDefinition.upsert({
        where: { key: def.key },
        update: {
          label: def.label,
          fieldType: def.fieldType,
          options: (def.options ?? []) as never,
          isRequired: def.isRequired,
          showInGrid: def.showInGrid,
          sortOrder: def.sortOrder,
        },
        create: {
          key: def.key,
          label: def.label,
          fieldType: def.fieldType,
          options: (def.options ?? []) as never,
          isRequired: def.isRequired,
          showInGrid: def.showInGrid,
          sortOrder: def.sortOrder,
        },
      });
    }
  }

  let restoredCount = 0;
  for (const r of raw.reports || []) {
    await prisma.surveyReport.upsert({
      where: { reportRefNumber: r.reportRefNumber },
      update: {
        vehicleNo: r.vehicleNo,
        insuredName: r.insuredName,
        insuredPhoneNo: r.insuredPhoneNo ?? null,
        dateOfAssignment: new Date(r.dateOfAssignment),
        makeOfVehicle: r.makeOfVehicle,
        garageName: r.garageName,
        claimNumber: r.claimNumber ?? null,
        insuranceCompany: r.insuranceCompany,
        dateOfSurvey: r.dateOfSurvey ? new Date(r.dateOfSurvey) : null,
        statusOfReport: r.statusOfReport,
        tat: r.tat,
        tatOverride: r.tatOverride ?? null,
        surveyFees: Number(r.surveyFees || 0),
        reportSubmitDate: r.reportSubmitDate ? new Date(r.reportSubmitDate) : null,
        additionalInfo: r.additionalInfo ?? null,
        isUrgentFlag: Boolean(r.isUrgentFlag),
        customFields: (r.customFields ?? {}) as never,
        deletedAt: r.deletedAt ? new Date(r.deletedAt) : null,
        deleteReason: r.deleteReason ?? null,
      },
      create: {
        reportRefNumber: r.reportRefNumber,
        vehicleNo: r.vehicleNo,
        insuredName: r.insuredName,
        insuredPhoneNo: r.insuredPhoneNo ?? null,
        dateOfAssignment: new Date(r.dateOfAssignment),
        makeOfVehicle: r.makeOfVehicle,
        garageName: r.garageName,
        claimNumber: r.claimNumber ?? null,
        insuranceCompany: r.insuranceCompany,
        dateOfSurvey: r.dateOfSurvey ? new Date(r.dateOfSurvey) : null,
        statusOfReport: r.statusOfReport,
        tat: r.tat,
        tatOverride: r.tatOverride ?? null,
        surveyFees: Number(r.surveyFees || 0),
        reportSubmitDate: r.reportSubmitDate ? new Date(r.reportSubmitDate) : null,
        additionalInfo: r.additionalInfo ?? null,
        isUrgentFlag: Boolean(r.isUrgentFlag),
        customFields: (r.customFields ?? {}) as never,
        deletedAt: r.deletedAt ? new Date(r.deletedAt) : null,
        deleteReason: r.deleteReason ?? null,
      },
    });
    restoredCount++;
  }

  await prisma.auditLog.create({
    data: {
      actorId,
      actorName,
      action: "BACKUP_RESTORED",
      summary: `Restored ${restoredCount} survey records from snapshot ${backup.filename}`,
    },
  });

  return { restoredCount, filename: backup.filename };
}
