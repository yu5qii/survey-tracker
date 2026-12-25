"use client";

import React, { useMemo, useState, useCallback } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  createColumnHelper,
  type SortingState,
  type ColumnDef,
} from "@tanstack/react-table";
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  Plus,
  Download,
  Upload,
  AlertCircle,
  MessageSquare,
  Trash2,
  PanelRightOpen,
  CalendarDays,
  FilterX,
} from "lucide-react";
import {
  isToday,
  isThisWeek,
  isThisMonth,
  isBefore,
  startOfMonth,
  startOfDay,
} from "date-fns";
import type {
  SurveyReportRecord,
  CustomFieldDefinition,
  UserSummary,
  UserPermissions,
  ReportStatus,
} from "@/types/survey";
import { formatCurrencyINR, formatDateShort, STATUS_CONFIG, toInputDate } from "@/lib/format";
import { formatIdentifier, formatTitleCase } from "@/lib/textFormat";

type DateTabKey =
  | "all"
  | "overdue"
  | "this_week"
  | "active_month"
  | "completed_month"
  | "previous_months"
  | "custom";

interface SurveyGridViewProps {
  reports: SurveyReportRecord[];
  customFields: CustomFieldDefinition[];
  users: UserSummary[];
  permissions: UserPermissions;
  slaThresholds: { amberDays: number; redDays: number };
  globalSearch: string;
  onGlobalSearchChange: (v: string) => void;
  onSelectReport: (report: SurveyReportRecord) => void;
  onInlineUpdate: (reportId: number, patch: Record<string, unknown>) => Promise<void>;
  onRequestDelete: (report: SurveyReportRecord, mode: "soft" | "hard") => void;
  onOpenCreate: () => void;
  onOpenImport: () => void;
}

const columnHelper = createColumnHelper<SurveyReportRecord>();

export function SurveyGridView({
  reports,
  customFields,
  users,
  permissions,
  slaThresholds,
  globalSearch,
  onGlobalSearchChange,
  onSelectReport,
  onInlineUpdate,
  onRequestDelete,
  onOpenCreate,
  onOpenImport,
}: SurveyGridViewProps) {
  const [dateTab, setDateTab] = useState<DateTabKey>("all");
  const [dateGroupBy, setDateGroupBy] = useState<"dateOfAssignment" | "reportSubmitDate">(
    "dateOfAssignment"
  );
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  // Faceted filters
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [insurerFilter, setInsurerFilter] = useState<string>("ALL");
  const [garageFilter, setGarageFilter] = useState<string>("ALL");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("ALL");

  // Sorting & resizing
  const [sorting, setSorting] = useState<SortingState>([]);
  const [editingCell, setEditingCell] = useState<{
    rowId: number;
    colKey: string;
    value: string;
  } | null>(null);
  const [focusedCell, setFocusedCell] = useState<{ rowIdx: number; colIdx: number } | null>(
    null
  );
  const [exporting, setExporting] = useState(false);

  const insurers = useMemo(
    () => Array.from(new Set(reports.map((r) => r.insuranceCompany))).sort(),
    [reports]
  );
  const garages = useMemo(
    () => Array.from(new Set(reports.map((r) => r.garageName))).sort(),
    [reports]
  );

  // Tab counts
  const tabCounts = useMemo(() => {
    const now = new Date();
    const monthStart = startOfMonth(now);
    const counts: Record<DateTabKey, number> = {
      all: reports.length,
      overdue: 0,
      this_week: 0,
      active_month: 0,
      completed_month: 0,
      previous_months: 0,
      custom: reports.length,
    };

    for (const r of reports) {
      const targetStr =
        dateGroupBy === "reportSubmitDate" ? r.reportSubmitDate : r.dateOfAssignment;
      const d = targetStr ? new Date(targetStr) : null;

      if (
        (d && isToday(d)) ||
        (r.statusOfReport !== "COMPLETED" && r.tat > slaThresholds.amberDays)
      ) {
        counts.overdue++;
      }
      if (d && isThisWeek(d, { weekStartsOn: 1 })) counts.this_week++;
      if (d && isThisMonth(d) && r.statusOfReport !== "COMPLETED") counts.active_month++;
      if (d && isThisMonth(d) && r.statusOfReport === "COMPLETED") counts.completed_month++;
      if (d && isBefore(d, monthStart)) counts.previous_months++;
    }
    return counts;
  }, [reports, dateGroupBy, slaThresholds.amberDays]);

  const filteredData = useMemo(() => {
    const now = new Date();
    const monthStart = startOfMonth(now);
    const q = globalSearch.trim().toLowerCase();

    return reports.filter((r) => {
      // 1. Chronological Tab filter
      const targetStr =
        dateGroupBy === "reportSubmitDate" ? r.reportSubmitDate : r.dateOfAssignment;
      const d = targetStr ? new Date(targetStr) : null;

      if (dateTab === "overdue") {
        const isDueOrToday =
          (d && isToday(d)) ||
          (r.statusOfReport !== "COMPLETED" && r.tat > slaThresholds.amberDays);
        if (!isDueOrToday) return false;
      } else if (dateTab === "this_week") {
        if (!d || !isThisWeek(d, { weekStartsOn: 1 })) return false;
      } else if (dateTab === "active_month") {
        if (!d || !isThisMonth(d) || r.statusOfReport === "COMPLETED") return false;
      } else if (dateTab === "completed_month") {
        if (!d || !isThisMonth(d) || r.statusOfReport !== "COMPLETED") return false;
      } else if (dateTab === "previous_months") {
        if (!d || !isBefore(d, monthStart)) return false;
      } else if (dateTab === "custom") {
        if (!d) return false;
        if (customStart && d < startOfDay(new Date(customStart))) return false;
        if (customEnd) {
          const end = new Date(customEnd);
          end.setHours(23, 59, 59, 999);
          if (d > end) return false;
        }
      }

      // 2. Faceted filters
      if (statusFilter !== "ALL" && r.statusOfReport !== statusFilter) return false;
      if (insurerFilter !== "ALL" && r.insuranceCompany !== insurerFilter) return false;
      if (garageFilter !== "ALL" && r.garageName !== garageFilter) return false;
      if (assigneeFilter !== "ALL") {
        if (assigneeFilter === "UNASSIGNED" && r.assignedToUserId) return false;
        if (assigneeFilter !== "UNASSIGNED" && r.assignedToUserId !== assigneeFilter)
          return false;
      }

      // 3. Global search (including custom fields)
      if (q) {
        const hay = [
          r.reportRefNumber,
          r.vehicleNo,
          r.insuredName,
          r.insuredPhoneNo,
          r.makeOfVehicle,
          r.garageName,
          r.claimNumber,
          r.insuranceCompany,
          r.additionalInfo,
          r.assignedToUser?.fullName,
          ...Object.values(r.customFields || {}).map(String),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    reports,
    dateTab,
    dateGroupBy,
    customStart,
    customEnd,
    statusFilter,
    insurerFilter,
    garageFilter,
    assigneeFilter,
    globalSearch,
    slaThresholds.amberDays,
  ]);

  const commitInlineEdit = useCallback(
    async (reportId: number, colKey: string, rawVal: string, isCustom = false) => {
      setEditingCell(null);
      if (isCustom) {
        await onInlineUpdate(reportId, { customFields: { [colKey]: rawVal } });
        return;
      }
      if (colKey === "surveyFees") {
        await onInlineUpdate(reportId, { surveyFees: Number(rawVal || 0) });
      } else if (colKey === "tatOverride") {
        await onInlineUpdate(reportId, {
          tatOverride: rawVal.trim() === "" ? null : Number(rawVal),
        });
      } else if (colKey === "dateOfSurvey" || colKey === "reportSubmitDate") {
        await onInlineUpdate(reportId, { [colKey]: rawVal || null });
      } else if (
        colKey === "vehicleNo" ||
        colKey === "claimNumber" ||
        colKey === "reportRefNumber"
      ) {
        await onInlineUpdate(reportId, { [colKey]: formatIdentifier(rawVal) });
      } else if (
        colKey === "insuredName" ||
        colKey === "makeOfVehicle" ||
        colKey === "garageName" ||
        colKey === "insuranceCompany" ||
        colKey === "additionalInfo"
      ) {
        await onInlineUpdate(reportId, { [colKey]: formatTitleCase(rawVal) });
      } else {
        await onInlineUpdate(reportId, { [colKey]: rawVal });
      }
    },
    [onInlineUpdate]
  );

  const renderEditableText = useCallback(
    (
      row: SurveyReportRecord,
      colKey: string,
      displayValue: string,
      rawValue: string,
      opts?: {
        mono?: boolean;
        inputType?: "text" | "number" | "date";
        isCustom?: boolean;
        urgent?: boolean;
      }
    ) => {
      const isEditing = editingCell?.rowId === row.id && editingCell?.colKey === colKey;
      if (isEditing) {
        return (
          <input
            autoFocus
            type={opts?.inputType || "text"}
            value={editingCell.value}
            onChange={(e) =>
              setEditingCell({ ...editingCell, value: e.target.value })
            }
            onBlur={() =>
              commitInlineEdit(row.id, colKey, editingCell.value, opts?.isCustom)
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitInlineEdit(row.id, colKey, editingCell.value, opts?.isCustom);
              } else if (e.key === "Escape") {
                e.preventDefault();
                setEditingCell(null);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full h-6 px-1.5 text-xs bg-white border border-blue-500 rounded focus:outline-none tabular-nums"
          />
        );
      }

      return (
        <div
          onDoubleClick={(e) => {
            e.stopPropagation();
            setEditingCell({ rowId: row.id, colKey, value: rawValue });
          }}
          title="Double-click or press Enter to edit inline"
          className={`truncate cursor-text py-0.5 ${
            opts?.mono ? "font-mono tabular-nums" : ""
          } ${opts?.urgent ? "text-rose-700 font-medium" : ""}`}
        >
          {displayValue || <span className="text-slate-300">—</span>}
        </div>
      );
    },
    [editingCell, commitInlineEdit]
  );

  const columns = useMemo<ColumnDef<SurveyReportRecord, unknown>[]>(() => {
    const baseCols: ColumnDef<SurveyReportRecord, unknown>[] = [
      columnHelper.accessor("reportRefNumber", {
        header: "Ref #",
        size: 105,
        cell: (info) => {
          const row = info.row.original;
          return (
            <button
              type="button"
              onClick={() => onSelectReport(row)}
              className="font-mono tabular-nums text-xs font-semibold text-[#0F172A] hover:text-blue-600 flex items-center gap-1"
            >
              {row.isUrgentFlag && (
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500 shrink-0" />
              )}
              {info.getValue()}
            </button>
          );
        },
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("vehicleNo", {
        header: "Vehicle No",
        size: 112,
        cell: (info) =>
          renderEditableText(
            info.row.original,
            "vehicleNo",
            info.getValue(),
            info.getValue(),
            { mono: true }
          ),
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("insuredName", {
        header: "Insured Name",
        size: 145,
        cell: (info) =>
          renderEditableText(
            info.row.original,
            "insuredName",
            info.getValue(),
            info.getValue()
          ),
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("insuredPhoneNo", {
        header: "Phone",
        size: 112,
        cell: (info) =>
          renderEditableText(
            info.row.original,
            "insuredPhoneNo",
            info.getValue() || "",
            info.getValue() || "",
            { mono: true }
          ),
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("dateOfAssignment", {
        header: "Assigned",
        size: 98,
        cell: (info) => (
          <span className="font-mono tabular-nums text-xs text-[#64748B]">
            {formatDateShort(info.getValue())}
          </span>
        ),
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("makeOfVehicle", {
        header: "Make / Model",
        size: 140,
        cell: (info) =>
          renderEditableText(
            info.row.original,
            "makeOfVehicle",
            info.getValue(),
            info.getValue()
          ),
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("garageName", {
        header: "Garage",
        size: 135,
        cell: (info) =>
          renderEditableText(
            info.row.original,
            "garageName",
            info.getValue(),
            info.getValue()
          ),
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("claimNumber", {
        header: "Claim / Ref",
        size: 130,
        cell: (info) =>
          renderEditableText(
            info.row.original,
            "claimNumber",
            info.getValue() || "",
            info.getValue() || "",
            { mono: true }
          ),
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("insuranceCompany", {
        header: "Insurer",
        size: 155,
        cell: (info) =>
          renderEditableText(
            info.row.original,
            "insuranceCompany",
            info.getValue(),
            info.getValue()
          ),
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("dateOfSurvey", {
        header: "Survey Date",
        size: 108,
        cell: (info) =>
          renderEditableText(
            info.row.original,
            "dateOfSurvey",
            formatDateShort(info.getValue()),
            toInputDate(info.getValue()),
            { mono: true, inputType: "date" }
          ),
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("statusOfReport", {
        header: "Status",
        size: 126,
        cell: (info) => {
          const row = info.row.original;
          const cfg = STATUS_CONFIG[row.statusOfReport];
          return (
            <select
              value={row.statusOfReport}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) =>
                onInlineUpdate(row.id, {
                  statusOfReport: e.target.value as ReportStatus,
                })
              }
              className={`h-6 px-2 text-[11px] font-medium rounded-full border cursor-pointer focus:outline-none ${cfg.bg} ${cfg.text} ${cfg.border}`}
            >
              {Object.entries(STATUS_CONFIG).map(([key, meta]) => (
                <option key={key} value={key} className="bg-white text-[#0F172A]">
                  {meta.label}
                </option>
              ))}
            </select>
          );
        },
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("tat", {
        header: "TAT",
        size: 74,
        cell: (info) => {
          const row = info.row.original;
          const sev = row.slaSeverity || "OK";
          const pillCls =
            sev === "BREACH"
              ? "bg-rose-100 text-rose-800 border-rose-200"
              : sev === "WARNING"
              ? "bg-amber-100 text-amber-800 border-amber-200"
              : "bg-slate-100 text-slate-700 border-slate-200";

          const isEditing =
            editingCell?.rowId === row.id && editingCell?.colKey === "tatOverride";
          if (isEditing) {
            return renderEditableText(
              row,
              "tatOverride",
              `${row.tat}d`,
              row.tatOverride !== null ? String(row.tatOverride) : "",
              { mono: true, inputType: "number" }
            );
          }

          return (
            <span
              onDoubleClick={(e) => {
                e.stopPropagation();
                setEditingCell({
                  rowId: row.id,
                  colKey: "tatOverride",
                  value: row.tatOverride !== null ? String(row.tatOverride) : String(row.tat),
                });
              }}
              title="Auto-calculated TAT (double-click to override)"
              className={`inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono tabular-nums font-medium rounded border cursor-text ${pillCls}`}
            >
              {row.tat}d
            </span>
          );
        },
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("surveyFees", {
        header: "Fees",
        size: 96,
        cell: (info) =>
          renderEditableText(
            info.row.original,
            "surveyFees",
            formatCurrencyINR(info.getValue()),
            String(info.getValue() || 0),
            { mono: true, inputType: "number" }
          ),
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("reportSubmitDate", {
        header: "Submit Date",
        size: 108,
        cell: (info) =>
          renderEditableText(
            info.row.original,
            "reportSubmitDate",
            formatDateShort(info.getValue()),
            toInputDate(info.getValue()),
            { mono: true, inputType: "date" }
          ),
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("assignedToUserId", {
        header: "Assignee",
        size: 135,
        cell: (info) => {
          const row = info.row.original;
          return (
            <select
              value={row.assignedToUserId || ""}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) =>
                onInlineUpdate(row.id, { assignedToUserId: e.target.value || null })
              }
              className="w-full h-6 px-1.5 text-xs bg-transparent hover:bg-white border border-transparent hover:border-[#E2E8F0] rounded focus:outline-none truncate"
            >
              <option value="">Unassigned</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>
          );
        },
      }) as ColumnDef<SurveyReportRecord, unknown>,

      columnHelper.accessor("additionalInfo", {
        header: "Additional Info",
        size: 210,
        cell: (info) => {
          const row = info.row.original;
          return renderEditableText(
            row,
            "additionalInfo",
            info.getValue() || "",
            info.getValue() || "",
            { urgent: row.isUrgentFlag }
          );
        },
      }) as ColumnDef<SurveyReportRecord, unknown>,
    ];

    // Dynamic Custom Field columns configured in Settings
    const customCols: ColumnDef<SurveyReportRecord, unknown>[] = customFields
      .filter((cf) => cf.showInGrid)
      .map((cf) => ({
        id: `custom_${cf.key}`,
        header: cf.label,
        size: 130,
        accessorFn: (row: SurveyReportRecord) => row.customFields?.[cf.key] ?? "",
        cell: (info) => {
          const row = info.row.original;
          const val = row.customFields?.[cf.key];
          if (cf.fieldType === "CHECKBOX") {
            return (
              <input
                type="checkbox"
                checked={Boolean(val)}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) =>
                  onInlineUpdate(row.id, {
                    customFields: { [cf.key]: e.target.checked },
                  })
                }
                className="rounded border-slate-300 cursor-pointer"
              />
            );
          }
          if (cf.fieldType === "DROPDOWN") {
            return (
              <select
                value={String(val ?? "")}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) =>
                  onInlineUpdate(row.id, {
                    customFields: { [cf.key]: e.target.value },
                  })
                }
                className="w-full h-6 px-1 text-xs bg-transparent hover:bg-white border border-transparent hover:border-[#E2E8F0] rounded"
              >
                <option value="">—</option>
                {cf.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            );
          }
          const display =
            cf.fieldType === "CURRENCY" && val !== undefined && val !== ""
              ? formatCurrencyINR(Number(val))
              : cf.fieldType === "DATE" && val
              ? formatDateShort(String(val))
              : String(val ?? "");
          return renderEditableText(row, cf.key, display, String(val ?? ""), {
            isCustom: true,
            mono: cf.fieldType === "CURRENCY" || cf.fieldType === "NUMBER" || cf.fieldType === "DATE",
            inputType:
              cf.fieldType === "CURRENCY" || cf.fieldType === "NUMBER"
                ? "number"
                : cf.fieldType === "DATE"
                ? "date"
                : "text",
          });
        },
      }));

    const actionsCol: ColumnDef<SurveyReportRecord, unknown> = {
      id: "actions",
      header: "",
      size: 92,
      enableSorting: false,
      enableResizing: false,
      cell: (info) => {
        const row = info.row.original;
        const notesCount = row._count?.notes ?? 0;
        return (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => onSelectReport(row)}
              title="Open Record Detail Drawer"
              className="h-6 px-1.5 text-[11px] text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 rounded flex items-center gap-1"
            >
              <MessageSquare className="w-3 h-3" />
              {notesCount > 0 && <span className="tabular-nums">{notesCount}</span>}
              <PanelRightOpen className="w-3 h-3" />
            </button>
            {permissions.canSoftDeleteReport && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRequestDelete(row, "soft");
                }}
                title="Archive to Trash (Manager+)"
                className="h-6 w-6 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded flex items-center justify-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        );
      },
    };

    return [...baseCols, ...customCols, actionsCol];
  }, [
    customFields,
    users,
    permissions.canSoftDeleteReport,
    editingCell,
    renderEditableText,
    onSelectReport,
    onInlineUpdate,
    onRequestDelete,
  ]);

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: filteredData,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    columnResizeMode: "onChange",
  });

  async function handleExport(format: "xlsx" | "csv") {
    setExporting(true);
    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportIds: filteredData.map((r) => r.id),
          format,
        }),
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `survey-reports-${new Date().toISOString().slice(0, 10)}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  function handleCellKeyDown(
    e: React.KeyboardEvent<HTMLTableCellElement>,
    rowIdx: number,
    colIdx: number,
    row: SurveyReportRecord,
    colId: string
  ) {
    if (editingCell) return;
    const totalRows = table.getRowModel().rows.length;
    const totalCols = table.getVisibleLeafColumns().length;

    if (e.key === "ArrowDown" && rowIdx < totalRows - 1) {
      e.preventDefault();
      setFocusedCell({ rowIdx: rowIdx + 1, colIdx });
    } else if (e.key === "ArrowUp" && rowIdx > 0) {
      e.preventDefault();
      setFocusedCell({ rowIdx: rowIdx - 1, colIdx });
    } else if (e.key === "ArrowRight" && colIdx < totalCols - 1) {
      e.preventDefault();
      setFocusedCell({ rowIdx, colIdx: colIdx + 1 });
    } else if (e.key === "ArrowLeft" && colIdx > 0) {
      e.preventDefault();
      setFocusedCell({ rowIdx, colIdx: colIdx - 1 });
    } else if (e.key === "Enter") {
      if (colId === "reportRefNumber" || colId === "actions") {
        onSelectReport(row);
      } else {
        const editableMap: Record<string, string> = {
          vehicleNo: row.vehicleNo,
          insuredName: row.insuredName,
          insuredPhoneNo: row.insuredPhoneNo || "",
          makeOfVehicle: row.makeOfVehicle,
          garageName: row.garageName,
          claimNumber: row.claimNumber || "",
          insuranceCompany: row.insuranceCompany,
          surveyFees: String(row.surveyFees || 0),
          additionalInfo: row.additionalInfo || "",
        };
        if (colId in editableMap) {
          e.preventDefault();
          setEditingCell({ rowId: row.id, colKey: colId, value: editableMap[colId] });
        }
      }
    }
  }

  const DATE_TABS: Array<{
    key: DateTabKey;
    label: string;
    dotClass: string;
    activeClass: string;
  }> = [
    {
      key: "all",
      label: "All Reports",
      dotClass: "bg-slate-500",
      activeClass: "bg-slate-900 text-white border-slate-900",
    },
    {
      key: "overdue",
      label: "Today / Overdue",
      dotClass: "bg-rose-500",
      activeClass: "bg-rose-50 text-rose-800 border-rose-300",
    },
    {
      key: "this_week",
      label: "This Week",
      dotClass: "bg-amber-500",
      activeClass: "bg-amber-50 text-amber-800 border-amber-300",
    },
    {
      key: "active_month",
      label: "Active Month",
      dotClass: "bg-blue-600",
      activeClass: "bg-blue-50 text-blue-800 border-blue-300",
    },
    {
      key: "completed_month",
      label: "Completed Month",
      dotClass: "bg-emerald-600",
      activeClass: "bg-emerald-50 text-emerald-800 border-emerald-300",
    },
    {
      key: "previous_months",
      label: "Previous Months",
      dotClass: "bg-indigo-500",
      activeClass: "bg-indigo-50 text-indigo-800 border-indigo-300",
    },
    {
      key: "custom",
      label: "Custom Range",
      dotClass: "bg-slate-400",
      activeClass: "bg-slate-100 text-[#0F172A] border-slate-300",
    },
  ];

  const hasActiveFilters =
    statusFilter !== "ALL" ||
    insurerFilter !== "ALL" ||
    garageFilter !== "ALL" ||
    assigneeFilter !== "ALL" ||
    globalSearch.trim() !== "";

  return (
    <div className="space-y-3">
      {/* Date Color-Coded Tabs & Grouping Toggle */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {DATE_TABS.map((tab) => {
            const active = dateTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setDateTab(tab.key)}
                className={`h-7 px-2.5 text-xs font-medium rounded-md border transition flex items-center gap-1.5 ${
                  active
                    ? tab.activeClass
                    : "bg-white text-[#64748B] border-[#E2E8F0] hover:bg-slate-50 hover:text-[#0F172A]"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${tab.dotClass}`} />
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] tabular-nums px-1 rounded ${
                    active && tab.key === "all"
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-[#64748B]"
                  }`}
                >
                  {tabCounts[tab.key]}
                </span>
              </button>
            );
          })}

          {dateTab === "custom" && (
            <div className="flex items-center gap-1.5 ml-1">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-7 px-2 text-xs border border-[#E2E8F0] rounded-md tabular-nums"
              />
              <span className="text-xs text-[#64748B]">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-7 px-2 text-xs border border-[#E2E8F0] rounded-md tabular-nums"
              />
            </div>
          )}
        </div>

        {/* Toggle Grouping by Date of Assignment vs Report Submit Date */}
        <div className="flex items-center gap-1.5 bg-[#F8FAFC] p-0.5 border border-[#E2E8F0] rounded-md">
          <CalendarDays className="w-3.5 h-3.5 text-[#64748B] ml-1.5" />
          <button
            type="button"
            onClick={() => setDateGroupBy("dateOfAssignment")}
            className={`h-6 px-2 text-[11px] font-medium rounded transition ${
              dateGroupBy === "dateOfAssignment"
                ? "bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]"
                : "text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            Assigned Date
          </button>
          <button
            type="button"
            onClick={() => setDateGroupBy("reportSubmitDate")}
            className={`h-6 px-2 text-[11px] font-medium rounded transition ${
              dateGroupBy === "reportSubmitDate"
                ? "bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]"
                : "text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            Submit Date
          </button>
        </div>
      </div>

      {/* Toolbar: Search, Faceted Filters, Import/Export, Create */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder="Search ref, vehicle, insured, claim, garage..."
              value={globalSearch}
              onChange={(e) => onGlobalSearchChange(e.target.value)}
              className="h-7.5 w-64 pl-8 pr-3 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-slate-400"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-7.5 px-2 text-xs bg-white border border-[#E2E8F0] rounded-md text-[#0F172A]"
          >
            <option value="ALL">All Statuses</option>
            {Object.entries(STATUS_CONFIG).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>

          <select
            value={insurerFilter}
            onChange={(e) => setInsurerFilter(e.target.value)}
            className="h-7.5 px-2 text-xs bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] max-w-[165px]"
          >
            <option value="ALL">All Insurers</option>
            {insurers.map((ins) => (
              <option key={ins} value={ins}>
                {ins}
              </option>
            ))}
          </select>

          <select
            value={garageFilter}
            onChange={(e) => setGarageFilter(e.target.value)}
            className="h-7.5 px-2 text-xs bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] max-w-[155px]"
          >
            <option value="ALL">All Garages</option>
            {garages.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="h-7.5 px-2 text-xs bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] max-w-[150px]"
          >
            <option value="ALL">All Assignees</option>
            <option value="UNASSIGNED">Unassigned</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("ALL");
                setInsurerFilter("ALL");
                setGarageFilter("ALL");
                setAssigneeFilter("ALL");
                onGlobalSearchChange("");
              }}
              className="h-7.5 px-2 text-xs text-rose-600 hover:bg-rose-50 rounded-md flex items-center gap-1"
            >
              <FilterX className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {permissions.canImportExcel && (
            <button
              type="button"
              onClick={onOpenImport}
              className="h-7.5 px-2.5 text-xs font-medium text-[#0F172A] bg-white hover:bg-slate-50 border border-[#E2E8F0] rounded-md flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-[#64748B]" />
              Import Excel
            </button>
          )}
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport("xlsx")}
            className="h-7.5 px-2.5 text-xs font-medium text-[#0F172A] bg-white hover:bg-slate-50 border border-[#E2E8F0] rounded-md flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-[#64748B]" />
            Export .xlsx
          </button>
          {permissions.canCreateReport && (
            <button
              type="button"
              onClick={onOpenCreate}
              className="h-7.5 px-3 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              New Report
            </button>
          )}
        </div>
      </div>

      {/* High-Density Spreadsheet Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden shadow-2xs">
        <div className="overflow-x-auto max-h-[calc(100vh-260px)]">
          <table
            className="w-full border-collapse text-left"
            style={{ width: table.getCenterTotalSize() }}
          >
            <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#E2E8F0]">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        style={{ width: header.getSize() }}
                        className="relative px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] border-r border-[#E2E8F0] last:border-r-0 select-none"
                      >
                        <div
                          onClick={header.column.getToggleSortingHandler()}
                          className={`flex items-center justify-between gap-1 ${
                            header.column.getCanSort() ? "cursor-pointer hover:text-[#0F172A]" : ""
                          }`}
                        >
                          <span className="truncate">
                            {flexRender(
                              header.column.columnDef.header,
                              header.getContext()
                            )}
                          </span>
                          {header.column.getCanSort() && (
                            <span className="shrink-0">
                              {sorted === "asc" ? (
                                <ArrowUp className="w-3 h-3 text-[#0F172A]" />
                              ) : sorted === "desc" ? (
                                <ArrowDown className="w-3 h-3 text-[#0F172A]" />
                              ) : (
                                <ArrowUpDown className="w-3 h-3 opacity-35" />
                              )}
                            </span>
                          )}
                        </div>
                        {header.column.getCanResize() && (
                          <div
                            onMouseDown={header.getResizeHandler()}
                            onTouchStart={header.getResizeHandler()}
                            className={`absolute right-0 top-0 h-full w-1 cursor-col-resize select-none touch-none hover:bg-blue-500 ${
                              header.column.getIsResizing() ? "bg-blue-600" : ""
                            }`}
                          />
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs">
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={table.getVisibleLeafColumns().length}
                    className="py-12 text-center text-xs text-[#64748B]"
                  >
                    No survey reports match the current filters or date bucket.
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row, rowIdx) => {
                  const orig = row.original;
                  const rowBg =
                    orig.slaSeverity === "BREACH"
                      ? "bg-rose-50/55 hover:bg-rose-50"
                      : orig.slaSeverity === "WARNING"
                      ? "bg-amber-50/45 hover:bg-amber-50/80"
                      : "bg-white hover:bg-slate-50/80";

                  return (
                    <tr key={row.id} className={`transition-colors ${rowBg}`}>
                      {row.getVisibleCells().map((cell, colIdx) => {
                        const isFocused =
                          focusedCell?.rowIdx === rowIdx && focusedCell?.colIdx === colIdx;
                        return (
                          <td
                            key={cell.id}
                            tabIndex={0}
                            onClick={() => setFocusedCell({ rowIdx, colIdx })}
                            onKeyDown={(e) =>
                              handleCellKeyDown(
                                e,
                                rowIdx,
                                colIdx,
                                orig,
                                cell.column.id
                              )
                            }
                            style={{ width: cell.column.getSize(), maxWidth: cell.column.getSize() }}
                            className={`px-2.5 py-1.5 border-r border-[#E2E8F0] last:border-r-0 align-middle focus:outline-none ${
                              isFocused ? "ring-2 ring-inset ring-blue-500/60" : ""
                            }`}
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Dense Footer Bar */}
        <div className="px-3 py-2 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
          <div className="flex items-center gap-4">
            <span className="tabular-nums">
              Showing <strong className="text-[#0F172A]">{filteredData.length}</strong> of{" "}
              {reports.length} reports
            </span>
            <span className="hidden sm:inline">
              Double-click cell or press <kbd className="px-1 py-0.5 bg-white border border-[#E2E8F0] rounded text-[10px]">Enter</kbd> to edit inline · Arrow keys navigate
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-xs bg-amber-300 inline-block" /> SLA &gt;{" "}
              {slaThresholds.amberDays}d
            </span>
            <span className="flex items-center gap-1">
              <AlertCircle className="w-3 h-3 text-rose-600" /> SLA &gt;{" "}
              {slaThresholds.redDays}d Breach
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
