"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  PanelRightOpen,
  FilterX,
} from "lucide-react";
import type { SurveyReportRecord } from "@/types/survey";
import { formatIdentifier, formatTitleCase } from "@/lib/textFormat";

interface ClaimTrackerViewProps {
  reports: SurveyReportRecord[];
  onSelectReport: (report: SurveyReportRecord) => void;
  onInlineUpdate: (reportId: number, patch: Record<string, unknown>) => Promise<void>;
}

type SortKey =
  | "dateOfAssignment"
  | "claimNumber"
  | "vehicleNo"
  | "insuredName"
  | "garageName"
  | "insuranceCompany"
  | "tat";

function formatDDMMYYYY(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "—";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function ClaimTrackerView({
  reports,
  onSelectReport,
  onInlineUpdate,
}: ClaimTrackerViewProps) {
  const [search, setSearch] = useState("");
  const [heatFilter, setHeatFilter] = useState<"ALL" | "CRITICAL" | "AMBER" | "NORMAL">("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("tat");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [editing, setEditing] = useState<{
    id: number;
    field: "claimNumber" | "vehicleNo" | "insuredName" | "garageName" | "insuranceCompany";
    value: string;
  } | null>(null);

  const counts = useMemo(() => {
    let critical = 0;
    let amber = 0;
    let normal = 0;
    for (const r of reports) {
      if (r.tat > 25) critical++;
      else if (r.tat >= 15) amber++;
      else normal++;
    }
    return { critical, amber, normal, total: reports.length };
  }, [reports]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = reports.filter((r) => {
      if (heatFilter === "CRITICAL" && r.tat <= 25) return false;
      if (heatFilter === "AMBER" && (r.tat < 15 || r.tat > 25)) return false;
      if (heatFilter === "NORMAL" && r.tat >= 15) return false;

      if (q) {
        const hay = [
          r.claimNumber,
          r.vehicleNo,
          r.insuredName,
          r.garageName,
          r.insuranceCompany,
          r.reportRefNumber,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "tat") {
        cmp = a.tat - b.tat;
      } else if (sortKey === "dateOfAssignment") {
        cmp =
          new Date(a.dateOfAssignment).getTime() -
          new Date(b.dateOfAssignment).getTime();
      } else {
        const av = String(a[sortKey] || "");
        const bv = String(b[sortKey] || "");
        cmp = av.localeCompare(bv);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [reports, search, heatFilter, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "tat" ? "desc" : "asc");
    }
  }

  async function commitEdit() {
    if (!editing) return;
    const { id, field, value } = editing;
    setEditing(null);
    const formatted =
      field === "claimNumber" || field === "vehicleNo"
        ? formatIdentifier(value)
        : formatTitleCase(value);
    await onInlineUpdate(id, { [field]: formatted });
  }

  function renderCell(
    row: SurveyReportRecord,
    field: "claimNumber" | "vehicleNo" | "insuredName" | "garageName" | "insuranceCompany",
    mono = false
  ) {
    const val = String(row[field] || "");
    const isEditing = editing?.id === row.id && editing?.field === field;

    if (isEditing) {
      return (
        <input
          autoFocus
          value={editing.value}
          onChange={(e) => setEditing({ ...editing, value: e.target.value })}
          onBlur={commitEdit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void commitEdit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              setEditing(null);
            }
          }}
          onClick={(e) => e.stopPropagation()}
          className={`w-full h-6 px-1.5 text-xs bg-white border border-blue-500 rounded focus:outline-none ${
            mono ? "font-mono uppercase" : ""
          }`}
        />
      );
    }

    return (
      <div
        onDoubleClick={(e) => {
          e.stopPropagation();
          setEditing({ id: row.id, field, value: val });
        }}
        title="Double-click to edit inline"
        className={`truncate cursor-text py-0.5 ${
          mono ? "font-mono tabular-nums" : ""
        }`}
      >
        {val || <span className="text-slate-400">—</span>}
      </div>
    );
  }

  const COLUMNS: Array<{ key: SortKey; label: string; alignRight?: boolean }> = [
    { key: "dateOfAssignment", label: "Date of Assignment" },
    { key: "claimNumber", label: "Claim Number" },
    { key: "vehicleNo", label: "Vehicle No." },
    { key: "insuredName", label: "Insured" },
    { key: "garageName", label: "Garage Name" },
    { key: "insuranceCompany", label: "Insurance Company" },
    { key: "tat", label: "TAT", alignRight: true },
  ];

  return (
    <div className="space-y-3">
      {/* Compact Header & TAT Heat Filter Pills */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHeatFilter("ALL")}
            className={`h-7 px-2.5 text-xs font-medium rounded-md border transition ${
              heatFilter === "ALL"
                ? "bg-[#0F172A] text-white border-[#0F172A]"
                : "bg-white text-[#64748B] border-[#E2E8F0] hover:bg-slate-50"
            }`}
          >
            All Claims ({counts.total})
          </button>
          <button
            type="button"
            onClick={() => setHeatFilter("CRITICAL")}
            className={`h-7 px-2.5 text-xs font-medium rounded-md border transition flex items-center gap-1.5 ${
              heatFilter === "CRITICAL"
                ? "bg-[#FEE2E2] text-rose-900 border-[#FECACA]"
                : "bg-white text-[#64748B] border-[#E2E8F0] hover:bg-[#FEE2E2]/50"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-rose-600" />
            TAT &gt; 25d ({counts.critical})
          </button>
          <button
            type="button"
            onClick={() => setHeatFilter("AMBER")}
            className={`h-7 px-2.5 text-xs font-medium rounded-md border transition flex items-center gap-1.5 ${
              heatFilter === "AMBER"
                ? "bg-[#FEF3C7] text-amber-900 border-[#FDE68A]"
                : "bg-white text-[#64748B] border-[#E2E8F0] hover:bg-[#FEF3C7]/50"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            TAT 15–25d ({counts.amber})
          </button>
          <button
            type="button"
            onClick={() => setHeatFilter("NORMAL")}
            className={`h-7 px-2.5 text-xs font-medium rounded-md border transition flex items-center gap-1.5 ${
              heatFilter === "NORMAL"
                ? "bg-slate-100 text-[#0F172A] border-slate-300"
                : "bg-white text-[#64748B] border-[#E2E8F0] hover:bg-slate-50"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-slate-300" />
            TAT &lt; 15d ({counts.normal})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder="Search claim, vehicle, insured, garage..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-7.5 w-64 pl-8 pr-3 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-slate-400"
            />
          </div>
          {(search || heatFilter !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setHeatFilter("ALL");
              }}
              className="h-7.5 px-2 text-xs text-rose-600 hover:bg-rose-50 rounded-md flex items-center gap-1"
            >
              <FilterX className="w-3.5 h-3.5" /> Reset
            </button>
          )}
        </div>
      </div>

      {/* Compact 7-Column Claim Tracker Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden shadow-2xs">
        <div className="overflow-x-auto max-h-[calc(100vh-230px)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#E2E8F0]">
              <tr>
                {COLUMNS.map((col) => {
                  const active = sortKey === col.key;
                  return (
                    <th
                      key={col.key}
                      onClick={() => toggleSort(col.key)}
                      className={`px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] border-r border-[#E2E8F0] last:border-r-0 cursor-pointer select-none hover:text-[#0F172A] ${
                        col.alignRight ? "text-right" : ""
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {col.label}
                        {active ? (
                          sortDir === "asc" ? (
                            <ArrowUp className="w-3 h-3 text-[#0F172A]" />
                          ) : (
                            <ArrowDown className="w-3 h-3 text-[#0F172A]" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-35" />
                        )}
                      </span>
                    </th>
                  );
                })}
                <th className="px-2 py-2.5 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#64748B]">
                    No claims match your current filter.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const rowTone =
                    row.tat > 25
                      ? "bg-[#FEE2E2] hover:bg-[#FEE2E2]/80 border-b border-[#FECACA]"
                      : row.tat >= 15
                      ? "bg-[#FEF3C7] hover:bg-[#FEF3C7]/80 border-b border-[#FDE68A]"
                      : "bg-white hover:bg-slate-50";

                  const tatBadge =
                    row.tat > 25
                      ? "bg-rose-700 text-white"
                      : row.tat >= 15
                      ? "bg-amber-600 text-white"
                      : "bg-slate-100 text-[#0F172A] border border-[#E2E8F0]";

                  return (
                    <tr
                      key={row.id}
                      onClick={() => onSelectReport(row)}
                      className={`cursor-pointer transition-colors ${rowTone}`}
                    >
                      <td className="px-3 py-2 font-mono tabular-nums text-[#0F172A] border-r border-black/5 whitespace-nowrap">
                        {formatDDMMYYYY(row.dateOfAssignment)}
                      </td>
                      <td className="px-3 py-2 border-r border-black/5 max-w-[160px]">
                        {renderCell(row, "claimNumber", true)}
                      </td>
                      <td className="px-3 py-2 border-r border-black/5 max-w-[130px] font-semibold">
                        {renderCell(row, "vehicleNo", true)}
                      </td>
                      <td className="px-3 py-2 border-r border-black/5 max-w-[180px]">
                        {renderCell(row, "insuredName")}
                      </td>
                      <td className="px-3 py-2 border-r border-black/5 max-w-[170px]">
                        {renderCell(row, "garageName")}
                      </td>
                      <td className="px-3 py-2 border-r border-black/5 max-w-[170px]">
                        {renderCell(row, "insuranceCompany")}
                      </td>
                      <td className="px-3 py-2 text-right border-r border-black/5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-mono tabular-nums font-semibold rounded ${tatBadge}`}
                        >
                          {row.tat}d
                        </span>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectReport(row);
                          }}
                          title="Open Record Detail Drawer"
                          className="p-1 text-[#64748B] hover:text-[#0F172A] rounded"
                        >
                          <PanelRightOpen className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-3 py-2 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
          <span className="tabular-nums">
            Showing <strong className="text-[#0F172A]">{rows.length}</strong> claims · Sorted by{" "}
            <strong className="text-[#0F172A]">{sortKey}</strong> ({sortDir})
          </span>
          <span>
            Double-click cells to edit inline · Click any row to open full Survey Detail Drawer
          </span>
        </div>
      </div>
    </div>
  );
}
