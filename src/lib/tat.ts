import type { ReportStatus } from "@/generated/prisma";

export interface SlaThresholds {
  amberDays: number;
  redDays: number;
}

export const DEFAULT_SLA_THRESHOLDS: SlaThresholds = {
  amberDays: 7,
  redDays: 15,
};

export type SlaSeverity = "OK" | "WARNING" | "BREACH";

/**
 * Computes Turnaround Time (TAT) in whole calendar days.
 * Uses explicit tatOverride when provided; otherwise computes difference
 * between dateOfAssignment and reportSubmitDate (or today if unsubmitted).
 */
export function calculateTatDays(params: {
  dateOfAssignment: Date | string;
  reportSubmitDate?: Date | string | null;
  tatOverride?: number | null;
  referenceDate?: Date;
}): number {
  if (
    params.tatOverride !== null &&
    params.tatOverride !== undefined &&
    !Number.isNaN(Number(params.tatOverride))
  ) {
    return Math.max(0, Math.round(Number(params.tatOverride)));
  }

  const start = new Date(params.dateOfAssignment);
  const end = params.reportSubmitDate
    ? new Date(params.reportSubmitDate)
    : params.referenceDate ?? new Date();

  const startUtc = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const endUtc = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  const diffDays = Math.floor((endUtc - startUtc) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

/**
 * Evaluates SLA breach severity for non-completed reports.
 */
export function evaluateSlaSeverity(
  tatDays: number,
  status: ReportStatus | string,
  thresholds: SlaThresholds = DEFAULT_SLA_THRESHOLDS
): SlaSeverity {
  if (status === "COMPLETED") return "OK";
  if (tatDays > thresholds.redDays) return "BREACH";
  if (tatDays > thresholds.amberDays) return "WARNING";
  return "OK";
}

export const STATUS_META: Record<
  ReportStatus,
  { label: string; badgeClass: string; dotClass: string; calendarColor: string }
> = {
  PENDING: {
    label: "Pending",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-500",
    calendarColor: "#64748B",
  },
  IN_PROGRESS: {
    label: "In Progress",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-600",
    calendarColor: "#2563EB",
  },
  SURVEY_DONE: {
    label: "Survey Done",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    dotClass: "bg-amber-500",
    calendarColor: "#D97706",
  },
  COMPLETED: {
    label: "Completed",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-600",
    calendarColor: "#059669",
  },
  ON_HOLD: {
    label: "On Hold",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    dotClass: "bg-rose-600",
    calendarColor: "#E11D48",
  },
};
