import { NextResponse } from "next/server";
import { format, startOfMonth, startOfYear } from "date-fns";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { calculateTatDays, DEFAULT_SLA_THRESHOLDS, evaluateSlaSeverity } from "@/lib/tat";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const now = new Date();
  const monthStart = startOfMonth(now);
  const yearStart = startOfYear(now);

  const [reports, users, slaSetting] = await Promise.all([
    prisma.surveyReport.findMany({
      where: { deletedAt: null },
      include: {
        assignedToUser: {
          select: { id: true, fullName: true, roleTitle: true, clearanceLevel: true },
        },
      },
      orderBy: { dateOfAssignment: "asc" },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, fullName: true, roleTitle: true, clearanceLevel: true },
    }),
    prisma.systemSetting.findUnique({ where: { key: "sla_thresholds" } }),
  ]);

  const thresholds =
    (slaSetting?.value as { amberDays: number; redDays: number } | null) ||
    DEFAULT_SLA_THRESHOLDS;

  let mtdCount = 0;
  let ytdCount = 0;
  let completedCount = 0;
  let pendingCount = 0;
  let totalTat = 0;
  let billedFees = 0;
  let pendingFees = 0;
  let slaWarningCount = 0;
  let slaBreachCount = 0;

  const byInsurerMap = new Map<string, { name: string; surveys: number; fees: number }>();
  const byGarageMap = new Map<string, { name: string; surveys: number; fees: number }>();
  const monthlyMap = new Map<string, { month: string; assigned: number; completed: number }>();
  const workloadMap = new Map<
    string,
    {
      userId: string;
      fullName: string;
      roleTitle: string;
      totalAssigned: number;
      pending: number;
      completed: number;
      avgTat: number;
      tatSum: number;
      feesTotal: number;
    }
  >();

  for (const u of users) {
    workloadMap.set(u.id, {
      userId: u.id,
      fullName: u.fullName,
      roleTitle: u.roleTitle,
      totalAssigned: 0,
      pending: 0,
      completed: 0,
      avgTat: 0,
      tatSum: 0,
      feesTotal: 0,
    });
  }

  for (const r of reports) {
    const fees = Number(r.surveyFees || 0);
    const tat = calculateTatDays({
      dateOfAssignment: r.dateOfAssignment,
      reportSubmitDate: r.reportSubmitDate,
      tatOverride: r.tatOverride,
      referenceDate: now,
    });
    const severity = evaluateSlaSeverity(tat, r.statusOfReport, thresholds);
    if (severity === "WARNING") slaWarningCount++;
    if (severity === "BREACH") slaBreachCount++;

    if (r.dateOfAssignment >= monthStart) mtdCount++;
    if (r.dateOfAssignment >= yearStart) ytdCount++;

    totalTat += tat;
    if (r.statusOfReport === "COMPLETED") {
      completedCount++;
      billedFees += fees;
    } else {
      pendingCount++;
      pendingFees += fees;
    }

    const ins = byInsurerMap.get(r.insuranceCompany) ?? {
      name: r.insuranceCompany,
      surveys: 0,
      fees: 0,
    };
    ins.surveys += 1;
    ins.fees += fees;
    byInsurerMap.set(r.insuranceCompany, ins);

    const gar = byGarageMap.get(r.garageName) ?? {
      name: r.garageName,
      surveys: 0,
      fees: 0,
    };
    gar.surveys += 1;
    gar.fees += fees;
    byGarageMap.set(r.garageName, gar);

    const monthKey = format(r.dateOfAssignment, "yyyy-MM");
    const monthLabel = format(r.dateOfAssignment, "MMM yy");
    const mEntry = monthlyMap.get(monthKey) ?? {
      month: monthLabel,
      assigned: 0,
      completed: 0,
    };
    mEntry.assigned += 1;
    if (r.statusOfReport === "COMPLETED") mEntry.completed += 1;
    monthlyMap.set(monthKey, mEntry);

    if (r.assignedToUserId && workloadMap.has(r.assignedToUserId)) {
      const w = workloadMap.get(r.assignedToUserId)!;
      w.totalAssigned += 1;
      w.tatSum += tat;
      w.feesTotal += fees;
      if (r.statusOfReport === "COMPLETED") w.completed += 1;
      else w.pending += 1;
    }
  }

  const total = reports.length;
  const avgTat = total > 0 ? Number((totalTat / total).toFixed(1)) : 0;
  const completionRate = total > 0 ? Math.round((completedCount / total) * 100) : 0;

  const workload = Array.from(workloadMap.values())
    .map((w) => ({
      ...w,
      avgTat: w.totalAssigned > 0 ? Number((w.tatSum / w.totalAssigned).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.totalAssigned - a.totalAssigned);

  return NextResponse.json({
    kpis: {
      totalReports: total,
      mtdCount,
      ytdCount,
      completedCount,
      pendingCount,
      completionRate,
      avgTat,
      billedFees,
      pendingFees,
      slaWarningCount,
      slaBreachCount,
    },
    byInsurer: Array.from(byInsurerMap.values()).sort((a, b) => b.fees - a.fees),
    byGarage: Array.from(byGarageMap.values())
      .sort((a, b) => b.surveys - a.surveys)
      .slice(0, 10),
    monthlyTrend: Array.from(monthlyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v),
    workload,
  });
}
