"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  X,
  Pin,
  Send,
  BellPlus,
  CheckCircle2,
  Trash2,
  AlertTriangle,
  History,
  CheckSquare,
  Plus,
  Calendar,
} from "lucide-react";
import type {
  SurveyReportRecord,
  CustomFieldDefinition,
  UserSummary,
  UserPermissions,
  ReportStatus,
} from "@/types/survey";
import {
  STATUS_CONFIG,
  formatCurrencyINR,
  formatDateShort,
  toInputDate,
} from "@/lib/format";
import { formatIdentifier, formatTitleCase } from "@/lib/textFormat";

interface RecordDetailDrawerProps {
  reportId: number | null;
  customFields: CustomFieldDefinition[];
  users: UserSummary[];
  permissions: UserPermissions;
  onClose: () => void;
  onUpdated: () => Promise<void>;
  onRequestDelete: (report: SurveyReportRecord, mode: "soft" | "hard") => void;
}

export function RecordDetailDrawer({
  reportId,
  customFields,
  users,
  permissions,
  onClose,
  onUpdated,
  onRequestDelete,
}: RecordDetailDrawerProps) {
  const [detailState, setDetail] = useState<SurveyReportRecord | null>(null);
  const detail = detailState && detailState.id === reportId ? detailState : null;
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"details" | "notes" | "reminders" | "audit">(
    "details"
  );

  // Notes state
  const [noteText, setNoteText] = useState("");
  const [pinAlert, setPinAlert] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  // Reminder state
  const [reminderTitle, setReminderTitle] = useState("");
  const [reminderDue, setReminderDue] = useState(() => {
    const d = new Date(Date.now() + 3600 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [sendEmailReminder, setSendEmailReminder] = useState(true);

  // Checklist state
  const [newCheckTitle, setNewCheckTitle] = useState("");

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!reportId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/reports/${reportId}`);
      if (res.ok) {
        const data = await res.json();
        setDetail(data.report);
      }
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  useEffect(() => {
    if (!reportId) return;
    let active = true;
    fetch(`/api/reports/${reportId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setDetail(data.report);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportId]);

  if (!reportId) return null;

  async function patchReport(patch: Record<string, unknown>) {
    if (!detail) return;
    setErrorMsg(null);
    const res = await fetch(`/api/reports/${detail.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const d = await res.json();
      setErrorMsg(d.error || "Update failed.");
      return;
    }
    await loadDetail();
    await onUpdated();
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !noteText.trim()) return;
    setSavingNote(true);
    try {
      const res = await fetch(`/api/reports/${detail.id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: noteText, isPinnedAlert: pinAlert }),
      });
      if (res.ok) {
        setNoteText("");
        setPinAlert(false);
        await loadDetail();
        await onUpdated();
      }
    } finally {
      setSavingNote(false);
    }
  }

  async function handleDeleteNote(noteId: string) {
    if (!detail) return;
    const res = await fetch(`/api/reports/${detail.id}/notes?noteId=${noteId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const d = await res.json();
      setErrorMsg(d.error || "Failed to delete note.");
      return;
    }
    await loadDetail();
  }

  async function handleAddReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !reminderTitle.trim()) return;
    const res = await fetch("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reportId: detail.id,
        title: formatTitleCase(reminderTitle),
        dueAt: new Date(reminderDue).toISOString(),
        sendEmailReminder,
      }),
    });
    if (res.ok) {
      setReminderTitle("");
      await loadDetail();
    }
  }

  async function handleToggleReminder(remId: string, isCompleted: boolean) {
    await fetch(`/api/reminders/${remId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isCompleted }),
    });
    await loadDetail();
  }

  async function handleToggleChecklist(itemId: string, completed: boolean) {
    if (!detail) return;
    await fetch(`/api/reports/${detail.id}/checklists`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, completed }),
    });
    await loadDetail();
    await onUpdated();
  }

  async function handleAddChecklist(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !newCheckTitle.trim()) return;
    await fetch(`/api/reports/${detail.id}/checklists`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newCheckTitle }),
    });
    setNewCheckTitle("");
    await loadDetail();
    await onUpdated();
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30 backdrop-blur-[1px]">
      <div className="w-full max-w-2xl bg-white h-full border-l border-[#E2E8F0] shadow-2xl flex flex-col">
        {/* Sticky Drawer Header */}
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
          <div>
            {detail ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#0F172A]">
                    {detail.reportRefNumber}
                  </span>
                  <span className="font-mono text-xs px-2 py-0.5 bg-white border border-[#E2E8F0] rounded text-[#0F172A]">
                    {detail.vehicleNo}
                  </span>
                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                      STATUS_CONFIG[detail.statusOfReport].bg
                    } ${STATUS_CONFIG[detail.statusOfReport].text} ${
                      STATUS_CONFIG[detail.statusOfReport].border
                    }`}
                  >
                    {STATUS_CONFIG[detail.statusOfReport].label}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                    TAT: {detail.tat}d
                  </span>
                </div>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {detail.insuredName} · {detail.makeOfVehicle} · {detail.garageName}
                </p>
              </>
            ) : (
              <span className="text-xs text-[#64748B]">Loading survey record...</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {detail && permissions.canSoftDeleteReport && !detail.deletedAt && (
              <button
                type="button"
                onClick={() => onRequestDelete(detail, "soft")}
                className="h-7 px-2.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Archive
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-md hover:bg-slate-200/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-5 border-b border-[#E2E8F0] flex items-center gap-4 bg-white">
          {(
            [
              { id: "details", label: "Record & Checklists" },
              {
                id: "notes",
                label: `Notes (${detail?.notes?.length ?? 0})`,
              },
              {
                id: "reminders",
                label: `Reminders (${detail?.reminders?.length ?? 0})`,
              },
              {
                id: "audit",
                label: `Audit Log (${detail?.auditLogs?.length ?? 0})`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`py-2.5 text-xs font-medium border-b-2 transition ${
                activeTab === t.id
                  ? "border-[#0F172A] text-[#0F172A]"
                  : "border-transparent text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="mx-5 mt-3 px-3 py-2 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
            {errorMsg}
          </div>
        )}

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading && !detail ? (
            <div className="text-xs text-[#64748B]">Loading...</div>
          ) : !detail ? null : activeTab === "details" ? (
            <>
              {/* Pinned Critical Alerts Banner */}
              {(detail.notes || []).some((n) => n.isPinnedAlert) && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-800">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Pinned Critical Alerts
                  </div>
                  {(detail.notes || [])
                    .filter((n) => n.isPinnedAlert)
                    .map((n) => (
                      <p key={n.id} className="text-xs text-rose-700">
                        <strong>{n.author.fullName}:</strong> {n.content}
                      </p>
                    ))}
                </div>
              )}

              {/* Quick Assignment & Status Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#64748B] mb-1">
                    Status
                  </label>
                  <select
                    value={detail.statusOfReport}
                    onChange={(e) =>
                      patchReport({ statusOfReport: e.target.value as ReportStatus })
                    }
                    className="w-full h-8 px-2 text-xs bg-white border border-[#E2E8F0] rounded-md"
                  >
                    {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#64748B] mb-1">
                    Assigned To
                  </label>
                  <select
                    value={detail.assignedToUserId || ""}
                    onChange={(e) =>
                      patchReport({ assignedToUserId: e.target.value || null })
                    }
                    className="w-full h-8 px-2 text-xs bg-white border border-[#E2E8F0] rounded-md"
                  >
                    <option value="">Unassigned</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#64748B] mb-1">
                    Date of Survey
                  </label>
                  <input
                    type="date"
                    value={toInputDate(detail.dateOfSurvey)}
                    onChange={(e) =>
                      patchReport({ dateOfSurvey: e.target.value || null })
                    }
                    className="w-full h-8 px-2 text-xs tabular-nums bg-white border border-[#E2E8F0] rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[#64748B] mb-1">
                    Report Submit Date
                  </label>
                  <input
                    type="date"
                    value={toInputDate(detail.reportSubmitDate)}
                    onChange={(e) =>
                      patchReport({ reportSubmitDate: e.target.value || null })
                    }
                    className="w-full h-8 px-2 text-xs tabular-nums bg-white border border-[#E2E8F0] rounded-md"
                  />
                </div>
              </div>

              {/* Core Fields Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Insured Name
                  </label>
                  <input
                    defaultValue={detail.insuredName}
                    onBlur={(e) => {
                      const formatted = formatTitleCase(e.target.value);
                      e.target.value = formatted;
                      if (formatted !== detail.insuredName)
                        patchReport({ insuredName: formatted });
                    }}
                    className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Insured Phone
                  </label>
                  <input
                    defaultValue={detail.insuredPhoneNo || ""}
                    onBlur={(e) => {
                      if (e.target.value !== (detail.insuredPhoneNo || ""))
                        patchReport({ insuredPhoneNo: e.target.value });
                    }}
                    className="w-full h-8 px-2.5 font-mono tabular-nums border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Claim Number
                  </label>
                  <input
                    defaultValue={detail.claimNumber || ""}
                    onBlur={(e) => {
                      const formatted = formatIdentifier(e.target.value);
                      e.target.value = formatted;
                      if (formatted !== (detail.claimNumber || ""))
                        patchReport({ claimNumber: formatted });
                    }}
                    className="w-full h-8 px-2.5 font-mono border border-[#E2E8F0] rounded-md uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Insurance Company
                  </label>
                  <input
                    defaultValue={detail.insuranceCompany}
                    onBlur={(e) => {
                      const formatted = formatTitleCase(e.target.value);
                      e.target.value = formatted;
                      if (formatted !== detail.insuranceCompany)
                        patchReport({ insuranceCompany: formatted });
                    }}
                    className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Garage Name
                  </label>
                  <input
                    defaultValue={detail.garageName}
                    onBlur={(e) => {
                      const formatted = formatTitleCase(e.target.value);
                      e.target.value = formatted;
                      if (formatted !== detail.garageName)
                        patchReport({ garageName: formatted });
                    }}
                    className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Survey Fees ({formatCurrencyINR(detail.surveyFees)})
                  </label>
                  <input
                    type="number"
                    defaultValue={detail.surveyFees}
                    onBlur={(e) => {
                      if (Number(e.target.value) !== detail.surveyFees)
                        patchReport({ surveyFees: Number(e.target.value || 0) });
                    }}
                    className="w-full h-8 px-2.5 font-mono tabular-nums border border-[#E2E8F0] rounded-md"
                  />
                </div>
              </div>

              {/* Additional Info + Urgent Flag */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-[#64748B]">
                    Additional Info
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-rose-700 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={detail.isUrgentFlag}
                      onChange={(e) => patchReport({ isUrgentFlag: e.target.checked })}
                      className="rounded border-rose-300"
                    />
                    Urgent Red Highlight
                  </label>
                </div>
                <textarea
                  rows={2}
                  defaultValue={detail.additionalInfo || ""}
                  onBlur={(e) => {
                    const formatted = formatTitleCase(e.target.value);
                    e.target.value = formatted;
                    if (formatted !== (detail.additionalInfo || ""))
                      patchReport({ additionalInfo: formatted });
                  }}
                  className={`w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-md ${
                    detail.isUrgentFlag ? "text-rose-700 bg-rose-50/30" : ""
                  }`}
                />
              </div>

              {/* Dynamic Custom Fields */}
              {customFields.length > 0 && (
                <div className="pt-3 border-t border-[#E2E8F0]">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-2.5">
                    Custom Fields
                  </h4>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {customFields.map((cf) => {
                      const val = detail.customFields?.[cf.key];
                      return (
                        <div key={cf.id}>
                          <label className="block text-[11px] text-[#64748B] mb-1">
                            {cf.label}
                          </label>
                          {cf.fieldType === "DROPDOWN" ? (
                            <select
                              value={String(val ?? "")}
                              onChange={(e) =>
                                patchReport({
                                  customFields: { [cf.key]: e.target.value },
                                })
                              }
                              className="w-full h-8 px-2 border border-[#E2E8F0] rounded-md bg-white"
                            >
                              <option value="">Select...</option>
                              {cf.options.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : cf.fieldType === "CHECKBOX" ? (
                            <label className="flex items-center gap-2 h-8 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(val)}
                                onChange={(e) =>
                                  patchReport({
                                    customFields: { [cf.key]: e.target.checked },
                                  })
                                }
                              />
                              Verified
                            </label>
                          ) : (
                            <input
                              type={
                                cf.fieldType === "NUMBER" || cf.fieldType === "CURRENCY"
                                  ? "number"
                                  : cf.fieldType === "DATE"
                                  ? "date"
                                  : "text"
                              }
                              defaultValue={String(val ?? "")}
                              onBlur={(e) =>
                                patchReport({
                                  customFields: { [cf.key]: e.target.value },
                                })
                              }
                              className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Task Checklists */}
              <div className="pt-3 border-t border-[#E2E8F0]">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                    <CheckSquare className="w-3.5 h-3.5" />
                    Workflow Checklists
                  </h4>
                  <span className="text-[11px] text-[#64748B] tabular-nums">
                    {detail.checklists.filter((c) => c.completed).length}/
                    {detail.checklists.length} done
                  </span>
                </div>
                <div className="space-y-1.5 mb-2.5">
                  {detail.checklists.map((item) => (
                    <label
                      key={item.id}
                      className="flex items-center justify-between p-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md cursor-pointer hover:bg-slate-100/70"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={item.completed}
                          onChange={(e) =>
                            handleToggleChecklist(item.id, e.target.checked)
                          }
                          className="rounded border-slate-300"
                        />
                        <span
                          className={`text-xs ${
                            item.completed
                              ? "line-through text-[#64748B]"
                              : "text-[#0F172A] font-medium"
                          }`}
                        >
                          {item.title}
                        </span>
                      </div>
                      {item.dueDate && (
                        <span className="text-[10px] font-mono tabular-nums text-[#64748B]">
                          Due {formatDateShort(item.dueDate)}
                        </span>
                      )}
                    </label>
                  ))}
                </div>
                <form onSubmit={handleAddChecklist} className="flex gap-2">
                  <input
                    placeholder="Add checklist step (e.g., Salvage collected)..."
                    value={newCheckTitle}
                    onChange={(e) => setNewCheckTitle(e.target.value)}
                    className="flex-1 h-7.5 px-2.5 text-xs border border-[#E2E8F0] rounded-md"
                  />
                  <button
                    type="submit"
                    className="h-7.5 px-3 text-xs font-medium bg-white border border-[#E2E8F0] hover:bg-slate-50 rounded-md flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </form>
              </div>
            </>
          ) : activeTab === "notes" ? (
            <div className="space-y-4">
              <form
                onSubmit={handleAddNote}
                className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2.5"
              >
                <textarea
                  rows={3}
                  placeholder="Write an update or @mention a colleague (e.g. @rahul please follow up with garage)..."
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded-md"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[10px] text-[#64748B] mr-1">Tag:</span>
                    {users.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() =>
                          setNoteText((prev) =>
                            `${prev}${prev && !prev.endsWith(" ") ? " " : ""}@${u.username} `
                          )
                        }
                        className="text-[10px] px-1.5 py-0.5 bg-white border border-[#E2E8F0] hover:border-blue-400 rounded text-[#0F172A]"
                      >
                        @{u.username}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-xs text-rose-700 font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pinAlert}
                        onChange={(e) => setPinAlert(e.target.checked)}
                      />
                      <Pin className="w-3 h-3" />
                      Pin Alert
                    </label>
                    <button
                      type="submit"
                      disabled={savingNote || !noteText.trim()}
                      className="h-7.5 px-3 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Send className="w-3 h-3" />
                      Post Note
                    </button>
                  </div>
                </div>
              </form>

              <div className="space-y-2.5">
                {(detail.notes || []).length === 0 ? (
                  <p className="text-xs text-[#64748B] text-center py-6">
                    No notes yet. Add an update or pin a critical alert above.
                  </p>
                ) : (
                  (detail.notes || []).map((n) => (
                    <div
                      key={n.id}
                      className={`p-3 rounded-lg border text-xs ${
                        n.isPinnedAlert
                          ? "bg-rose-50/70 border-rose-200"
                          : "bg-white border-[#E2E8F0]"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#0F172A]">
                            {n.author.fullName}
                          </span>
                          <span className="text-[10px] text-[#64748B]">
                            @{n.author.username}
                          </span>
                          {n.isPinnedAlert && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 bg-rose-100 text-rose-800 rounded">
                              <Pin className="w-2.5 h-2.5" /> PINNED ALERT
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[#64748B] tabular-nums">
                            {new Date(n.createdAt).toLocaleString()}
                          </span>
                          {permissions.canDeleteNote && (
                            <button
                              type="button"
                              onClick={() => handleDeleteNote(n.id)}
                              className="text-slate-400 hover:text-rose-600"
                              title="Delete note (Manager+)"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                        {n.content}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : activeTab === "reminders" ? (
            <div className="space-y-4">
              <form
                onSubmit={handleAddReminder}
                className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-2.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                  <BellPlus className="w-3.5 h-3.5 text-blue-600" />
                  Schedule Follow-Up Reminder
                </div>
                <input
                  required
                  placeholder={`e.g. Follow up with ${detail.garageName} for final bill`}
                  value={reminderTitle}
                  onChange={(e) => setReminderTitle(e.target.value)}
                  onBlur={(e) => setReminderTitle(formatTitleCase(e.target.value))}
                  className="w-full h-8 px-2.5 text-xs bg-white border border-[#E2E8F0] rounded-md"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
                    <input
                      type="datetime-local"
                      value={reminderDue}
                      onChange={(e) => setReminderDue(e.target.value)}
                      className="h-7.5 px-2 text-xs bg-white border border-[#E2E8F0] rounded-md tabular-nums"
                    />
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] text-[#0F172A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sendEmailReminder}
                      onChange={(e) => setSendEmailReminder(e.target.checked)}
                    />
                    Send email via Google
                  </label>
                  <button
                    type="submit"
                    className="h-7.5 px-3 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md"
                  >
                    Set Reminder
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {(detail.reminders || []).length === 0 ? (
                  <p className="text-xs text-[#64748B] text-center py-6">
                    No follow-up reminders scheduled for this report.
                  </p>
                ) : (
                  (detail.reminders || []).map((rem) => (
                    <div
                      key={rem.id}
                      className="p-3 bg-white border border-[#E2E8F0] rounded-lg flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p
                          className={`font-medium ${
                            rem.isCompleted
                              ? "line-through text-[#64748B]"
                              : "text-[#0F172A]"
                          }`}
                        >
                          {rem.title}
                        </p>
                        <p className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
                          Due: {new Date(rem.dueAt).toLocaleString()}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleReminder(rem.id, !rem.isCompleted)
                        }
                        className={`h-7 px-2.5 rounded-md border text-[11px] font-medium flex items-center gap-1 ${
                          rem.isCompleted
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-white text-[#0F172A] border-[#E2E8F0] hover:bg-slate-50"
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {rem.isCompleted ? "Done" : "Mark Done"}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {(detail.auditLogs || []).length === 0 ? (
                <p className="text-xs text-[#64748B] text-center py-6">
                  No audit events logged yet.
                </p>
              ) : (
                (detail.auditLogs || []).map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 bg-white border border-[#E2E8F0] rounded-lg flex items-start gap-2.5 text-xs"
                  >
                    <History className="w-3.5 h-3.5 text-[#64748B] mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <p className="text-[#0F172A]">{log.summary}</p>
                      {log.reason && (
                        <p className="text-[11px] text-rose-700 mt-0.5">
                          Reason: {log.reason}
                        </p>
                      )}
                      <p className="text-[10px] text-[#64748B] tabular-nums mt-0.5">
                        {log.action} · {new Date(log.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
