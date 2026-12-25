"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import {
  FileCheck2,
  Clock,
  IndianRupee,
  ClipboardList,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import type { AnalyticsData } from "@/types/survey";
import { formatCurrencyINR } from "@/lib/format";

export function ExecutiveSummaryView() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [breakdownBy, setBreakdownBy] = useState<"insurer" | "garage">("insurer");

  async function fetchAnalytics() {
    setLoading(true);
    try {
      const res = await fetch("/api/analytics");
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/analytics")
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d) setData(d);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading && !data) {
    return (
      <div className="p-8 text-xs text-[#64748B]">Loading executive analytics...</div>
    );
  }
  if (!data) return null;

  const { kpis, byInsurer, byGarage, monthlyTrend, workload } = data;
  const chartData = breakdownBy === "insurer" ? byInsurer : byGarage;

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Executive Summary &amp; SLA Performance
          </h2>
          <p className="text-xs text-[#64748B]">
            Real-time survey throughput, turnaround time, and fee realization across insurers.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchAnalytics}
          className="h-8 px-3 text-xs font-medium text-[#0F172A] bg-white hover:bg-slate-50 border border-[#E2E8F0] rounded-md flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#64748B]" />
          Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B] mb-2">
            <span>Surveys Assigned (MTD / YTD)</span>
            <ClipboardList className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-[#0F172A] tabular-nums">
            {kpis.mtdCount} <span className="text-sm font-normal text-[#64748B]">/ {kpis.ytdCount} YTD</span>
          </div>
          <p className="text-[11px] text-[#64748B] mt-1 tabular-nums">
            {kpis.totalReports} total active files in tracker
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B] mb-2">
            <span>Completion Rate</span>
            <FileCheck2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-[#0F172A] tabular-nums">
            {kpis.completionRate}%
          </div>
          <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 rounded-full"
              style={{ width: `${kpis.completionRate}%` }}
            />
          </div>
          <p className="text-[11px] text-[#64748B] mt-1 tabular-nums">
            {kpis.completedCount} completed · {kpis.pendingCount} open
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B] mb-2">
            <span>Average Turnaround Time</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-[#0F172A] tabular-nums">
            {kpis.avgTat} <span className="text-sm font-normal text-[#64748B]">days</span>
          </div>
          <div className="flex items-center gap-2 mt-1 text-[11px]">
            <span className="text-amber-700 font-medium tabular-nums">
              {kpis.slaWarningCount} warning
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-rose-700 font-medium flex items-center gap-1 tabular-nums">
              <AlertTriangle className="w-3 h-3" /> {kpis.slaBreachCount} breach
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B] mb-2">
            <span>Survey Fees (Billed vs Pending)</span>
            <IndianRupee className="w-4 h-4 text-[#0F172A]" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 tabular-nums">
            {formatCurrencyINR(kpis.billedFees)}
          </div>
          <p className="text-[11px] text-[#64748B] mt-1 tabular-nums">
            Pending realization:{" "}
            <strong className="text-[#0F172A]">{formatCurrencyINR(kpis.pendingFees)}</strong>
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Bar Chart: Surveys & Fees by Insurer / Garage */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-xs font-semibold text-[#0F172A]">
                Surveys &amp; Revenue Breakdown
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Fee volume (INR) and survey count
              </p>
            </div>
            <div className="flex bg-[#F8FAFC] p-0.5 border border-[#E2E8F0] rounded-md">
              <button
                type="button"
                onClick={() => setBreakdownBy("insurer")}
                className={`h-6 px-2.5 text-[11px] font-medium rounded ${
                  breakdownBy === "insurer"
                    ? "bg-white text-[#0F172A] shadow-2xs border border-[#E2E8F0]"
                    : "text-[#64748B]"
                }`}
              >
                By Insurer
              </button>
              <button
                type="button"
                onClick={() => setBreakdownBy("garage")}
                className={`h-6 px-2.5 text-[11px] font-medium rounded ${
                  breakdownBy === "garage"
                    ? "bg-white text-[#0F172A] shadow-2xs border border-[#E2E8F0]"
                    : "text-[#64748B]"
                }`}
              >
                By Garage
              </button>
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: "#64748B" }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                />
                <YAxis tick={{ fontSize: 10, fill: "#64748B" }} />
                <Tooltip
                  contentStyle={{
                    fontSize: "12px",
                    borderRadius: "8px",
                    borderColor: "#E2E8F0",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="fees" name="Fees (INR)" fill="#0F172A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="surveys" name="Surveys" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Line Chart: Monthly Survey Volume & Completion Trend */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <div className="mb-3">
            <h3 className="text-xs font-semibold text-[#0F172A]">
              Monthly Survey Volume &amp; Completion Trend
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Assigned assignments vs completed reports per month
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyTrend} margin={{ top: 8, right: 16, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} />
                <Tooltip
                  contentStyle={{
                    fontSize: "12px",
                    borderRadius: "8px",
                    borderColor: "#E2E8F0",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Line
                  type="monotone"
                  dataKey="assigned"
                  name="Assigned"
                  stroke="#2563EB"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="completed"
                  name="Completed"
                  stroke="#059669"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Workload Breakdown Table per Surveyor */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0]">
          <h3 className="text-xs font-semibold text-[#0F172A]">
            Surveyor &amp; Coordinator Workload Breakdown
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Team Member</th>
                <th className="px-4 py-2.5 font-semibold">Role</th>
                <th className="px-4 py-2.5 font-semibold text-right">Assigned</th>
                <th className="px-4 py-2.5 font-semibold text-right">Open</th>
                <th className="px-4 py-2.5 font-semibold text-right">Completed</th>
                <th className="px-4 py-2.5 font-semibold text-right">Avg TAT</th>
                <th className="px-4 py-2.5 font-semibold text-right">Total Fees</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {workload.map((w) => (
                <tr key={w.userId} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-[#0F172A]">
                    {w.fullName}
                  </td>
                  <td className="px-4 py-2.5 text-[#64748B]">{w.roleTitle}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {w.totalAssigned}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-amber-700">
                    {w.pending}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                    {w.completed}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {w.avgTat}d
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium">
                    {formatCurrencyINR(w.feesTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
