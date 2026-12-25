import type { ReportStatus } from "@/types/survey";

export function formatCurrencyINR(amount: number | string | null | undefined): string {
  const num = Number(amount || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDateShort(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  });
}

export function toInputDate(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export const STATUS_CONFIG: Record<
  ReportStatus,
  { label: string; bg: string; text: string; border: string; dot: string }
> = {
  PENDING: {
    label: "Pending",
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-200",
    dot: "bg-slate-500",
  },
  IN_PROGRESS: {
    label: "In Progress",
    bg: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-200",
    dot: "bg-blue-600",
  },
  SURVEY_DONE: {
    label: "Survey Done",
    bg: "bg-amber-50",
    text: "text-amber-700",
    border: "border-amber-200",
    dot: "bg-amber-500",
  },
  COMPLETED: {
    label: "Completed",
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
    dot: "bg-emerald-600",
  },
  ON_HOLD: {
    label: "On Hold",
    bg: "bg-rose-50",
    text: "text-rose-700",
    border: "border-rose-200",
    dot: "bg-rose-600",
  },
};

export const CLEARANCE_BADGES: Record<
  number,
  { label: string; short: string; className: string }
> = {
  1: {
    label: "Level 1 · Data Entry",
    short: "L1 Data Entry",
    className: "bg-slate-100 text-slate-700 border-slate-200",
  },
  2: {
    label: "Level 2 · Surveyor",
    short: "L2 Surveyor",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
  3: {
    label: "Level 3 · Manager",
    short: "L3 Manager",
    className: "bg-amber-50 text-amber-700 border-amber-200",
  },
  4: {
    label: "Level 4 · Super Admin",
    short: "L4 Super Admin",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};
