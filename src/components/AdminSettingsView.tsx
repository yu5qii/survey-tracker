"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Sliders,
  Plus,
  Trash2,
  RotateCcw,
  Users,
  Shield,
  Archive,
  Save,
} from "lucide-react";
import type {
  CustomFieldDefinition,
  CustomFieldType,
  SurveyReportRecord,
  UserPermissions,
  UserSummary,
} from "@/types/survey";
import { CLEARANCE_BADGES, formatDateShort } from "@/lib/format";
import { formatTitleCase } from "@/lib/textFormat";

interface AdminSettingsViewProps {
  permissions: UserPermissions;
  customFields: CustomFieldDefinition[];
  users: UserSummary[];
  slaThresholds: { amberDays: number; redDays: number };
  onRefreshAll: () => Promise<void>;
  onRequestDelete: (report: SurveyReportRecord, mode: "soft" | "hard") => void;
}

export function AdminSettingsView({
  permissions,
  customFields,
  users,
  slaThresholds,
  onRefreshAll,
  onRequestDelete,
}: AdminSettingsViewProps) {
  const [tab, setTab] = useState<"custom_fields" | "trash" | "users" | "sla">(
    "custom_fields"
  );

  // Custom field form
  const [cfLabel, setCfLabel] = useState("");
  const [cfType, setCfType] = useState<CustomFieldType>("TEXT");
  const [cfOptions, setCfOptions] = useState("");
  const [cfShowGrid, setCfShowGrid] = useState(true);

  // Archived reports (Trash)
  const [archivedReports, setArchivedReports] = useState<SurveyReportRecord[]>([]);

  // New user form
  const [newUser, setNewUser] = useState({
    fullName: "",
    email: "",
    roleTitle: "Field Surveyor",
    clearanceLevel: 2,
    phone: "",
    password: "",
  });

  // SLA thresholds
  const [amberDays, setAmberDays] = useState(slaThresholds.amberDays);
  const [redDays, setRedDays] = useState(slaThresholds.redDays);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadTrash = useCallback(async () => {
    if (!permissions.canSoftDeleteReport) return;
    const res = await fetch("/api/reports?archived=true");
    if (res.ok) {
      const d = await res.json();
      setArchivedReports(d.reports || []);
    }
  }, [permissions.canSoftDeleteReport]);

  useEffect(() => {
    if (tab !== "trash" || !permissions.canSoftDeleteReport) return;
    let active = true;
    fetch("/api/reports?archived=true")
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d) setArchivedReports(d.reports || []);
      });
    return () => {
      active = false;
    };
  }, [tab, permissions.canSoftDeleteReport]);

  async function handleAddCustomField(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    const res = await fetch("/api/custom-fields", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: cfLabel,
        fieldType: cfType,
        options:
          cfType === "DROPDOWN"
            ? cfOptions
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
        showInGrid: cfShowGrid,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      setCfLabel("");
      setCfOptions("");
      setStatusMsg(`Added custom field "${d.field.label}".`);
      await onRefreshAll();
    } else {
      setStatusMsg(d.error || "Failed to add custom field.");
    }
  }

  async function handleToggleGridVisibility(cf: CustomFieldDefinition) {
    await fetch(`/api/custom-fields/${cf.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ showInGrid: !cf.showInGrid }),
    });
    await onRefreshAll();
  }

  async function handleDeleteCustomField(cf: CustomFieldDefinition) {
    const res = await fetch(`/api/custom-fields/${cf.id}`, { method: "DELETE" });
    const d = await res.json();
    if (res.ok) {
      setStatusMsg(`Deleted custom field "${cf.label}".`);
      await onRefreshAll();
    } else {
      setStatusMsg(d.error || "Delete blocked.");
    }
  }

  async function handleRestoreReport(reportId: number) {
    const res = await fetch(`/api/reports/${reportId}/restore`, { method: "POST" });
    if (res.ok) {
      setStatusMsg("Report restored from Trash to active grid.");
      await loadTrash();
      await onRefreshAll();
    } else {
      const d = await res.json();
      setStatusMsg(d.error || "Restore failed.");
    }
  }

  async function handleClearanceChange(userId: string, clearanceLevel: number) {
    const res = await fetch(`/api/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clearanceLevel }),
    });
    if (res.ok) {
      setStatusMsg("Updated user clearance level.");
      await onRefreshAll();
    } else {
      const d = await res.json();
      setStatusMsg(d.error || "Failed to update clearance.");
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      ...newUser,
      fullName: formatTitleCase(newUser.fullName),
      roleTitle: formatTitleCase(newUser.roleTitle),
    };
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (res.ok) {
      setNewUser({
        fullName: "",
        email: "",
        roleTitle: "Field Surveyor",
        clearanceLevel: 2,
        phone: "",
        password: "",
      });
      setStatusMsg(
        `Invited ${d.user.fullName} (Clearance L${d.user.clearanceLevel}). They can sign in with Google (${d.user.email})${
          payload.password ? " or their assigned password." : "."
        }`
      );
      await onRefreshAll();
    } else {
      setStatusMsg(d.error || "Failed to create user.");
    }
  }

  async function handleSaveSla(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sla_thresholds: { amberDays: Number(amberDays), redDays: Number(redDays) },
      }),
    });
    if (res.ok) {
      setStatusMsg("Saved SLA TAT thresholds.");
      await onRefreshAll();
    } else {
      const d = await res.json();
      setStatusMsg(d.error || "Failed to save SLA settings.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Settings, Custom Fields &amp; Clearance Administration
          </h2>
          <p className="text-xs text-[#64748B]">
            Configure dynamic grid columns, manage archived Trash records, and enforce Level 1–4 RBAC.
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white p-1.5 border border-[#E2E8F0] rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab("custom_fields")}
          className={`h-7.5 px-3 text-xs font-medium rounded-md flex items-center gap-1.5 ${
            tab === "custom_fields"
              ? "bg-[#0F172A] text-white"
              : "text-[#64748B] hover:text-[#0F172A]"
          }`}
        >
          <Sliders className="w-3.5 h-3.5" /> Custom Fields
        </button>
        {permissions.canSoftDeleteReport && (
          <button
            type="button"
            onClick={() => setTab("trash")}
            className={`h-7.5 px-3 text-xs font-medium rounded-md flex items-center gap-1.5 ${
              tab === "trash"
                ? "bg-[#0F172A] text-white"
                : "text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            <Archive className="w-3.5 h-3.5" /> Trash / Archive
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab("users")}
          className={`h-7.5 px-3 text-xs font-medium rounded-md flex items-center gap-1.5 ${
            tab === "users"
              ? "bg-[#0F172A] text-white"
              : "text-[#64748B] hover:text-[#0F172A]"
          }`}
        >
          <Users className="w-3.5 h-3.5" /> Team &amp; Clearance
        </button>
        <button
          type="button"
          onClick={() => setTab("sla")}
          className={`h-7.5 px-3 text-xs font-medium rounded-md flex items-center gap-1.5 ${
            tab === "sla"
              ? "bg-[#0F172A] text-white"
              : "text-[#64748B] hover:text-[#0F172A]"
          }`}
        >
          <Shield className="w-3.5 h-3.5" /> SLA Rules
        </button>
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800">
          {statusMsg}
        </div>
      )}

      {tab === "custom_fields" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Add Custom Field Form */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[#0F172A]">
              Add Dynamic Column
            </h3>
            {!permissions.canManageCustomFields ? (
              <p className="text-xs text-[#64748B]">
                Level 3 Manager or Level 4 Super Admin clearance is required to add custom fields.
              </p>
            ) : (
              <form onSubmit={handleAddCustomField} className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Field Label *
                  </label>
                  <input
                    required
                    placeholder="e.g., Salvage Value"
                    value={cfLabel}
                    onChange={(e) => setCfLabel(e.target.value)}
                    className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#64748B] mb-1">
                    Field Type
                  </label>
                  <select
                    value={cfType}
                    onChange={(e) => setCfType(e.target.value as CustomFieldType)}
                    className="w-full h-8 px-2 border border-[#E2E8F0] rounded-md bg-white"
                  >
                    <option value="TEXT">Text</option>
                    <option value="NUMBER">Number</option>
                    <option value="CURRENCY">Currency (INR)</option>
                    <option value="DATE">Date</option>
                    <option value="DROPDOWN">Dropdown Select</option>
                    <option value="CHECKBOX">Checkbox</option>
                  </select>
                </div>
                {cfType === "DROPDOWN" && (
                  <div>
                    <label className="block text-[11px] text-[#64748B] mb-1">
                      Dropdown Options (comma-separated)
                    </label>
                    <input
                      required
                      placeholder="Cashless, Reimbursement, Total Loss"
                      value={cfOptions}
                      onChange={(e) => setCfOptions(e.target.value)}
                      className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
                    />
                  </div>
                )}
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfShowGrid}
                    onChange={(e) => setCfShowGrid(e.target.checked)}
                  />
                  Show column in Survey Data Grid
                </label>
                <button
                  type="submit"
                  className="w-full h-8 bg-[#0F172A] hover:bg-slate-800 text-white font-medium rounded-md flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Custom Field
                </button>
              </form>
            )}
          </div>

          {/* Existing Custom Fields List */}
          <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E8F0]">
              <h3 className="text-xs font-semibold text-[#0F172A]">
                Configured Custom Fields ({customFields.length})
              </h3>
            </div>
            <div className="divide-y divide-[#E2E8F0]">
              {customFields.map((cf) => (
                <div
                  key={cf.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#0F172A]">{cf.label}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 bg-slate-100 border border-[#E2E8F0] rounded">
                        {cf.fieldType}
                      </span>
                      <span className="text-[11px] font-mono text-[#64748B]">
                        key: {cf.key}
                      </span>
                    </div>
                    {cf.options.length > 0 && (
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        Options: {cf.options.join(", ")}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {permissions.canManageCustomFields && (
                      <label className="flex items-center gap-1.5 text-[11px] text-[#64748B] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cf.showInGrid}
                          onChange={() => handleToggleGridVisibility(cf)}
                        />
                        In Grid
                      </label>
                    )}
                    {permissions.canDeleteCustomFields && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomField(cf)}
                        title="Delete custom field (Level 4 Super Admin)"
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "trash" && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
            <div>
              <h3 className="text-xs font-semibold text-[#0F172A]">
                Archived Trash Bin ({archivedReports.length})
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Level 3 Managers can move reports here; Level 4 Super Admins can restore or permanently purge.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                <tr>
                  <th className="px-4 py-2 font-semibold">Ref #</th>
                  <th className="px-4 py-2 font-semibold">Vehicle</th>
                  <th className="px-4 py-2 font-semibold">Insured</th>
                  <th className="px-4 py-2 font-semibold">Archived On</th>
                  <th className="px-4 py-2 font-semibold">Delete Reason</th>
                  <th className="px-4 py-2 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {archivedReports.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#64748B]">
                      Trash is empty.
                    </td>
                  </tr>
                ) : (
                  archivedReports.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5 font-mono font-semibold">{r.reportRefNumber}</td>
                      <td className="px-4 py-2.5 font-mono">{r.vehicleNo}</td>
                      <td className="px-4 py-2.5">{r.insuredName}</td>
                      <td className="px-4 py-2.5 tabular-nums text-[#64748B]">
                        {formatDateShort(r.deletedAt)}
                      </td>
                      <td className="px-4 py-2.5 text-rose-700">{r.deleteReason || "—"}</td>
                      <td className="px-4 py-2.5 text-right">
                        {permissions.canRestoreReport ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleRestoreReport(r.id)}
                              className="h-7 px-2.5 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" /> Restore
                            </button>
                            {permissions.canHardDeleteReport && (
                              <button
                                type="button"
                                onClick={() => onRequestDelete(r, "hard")}
                                className="h-7 px-2.5 text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" /> Purge
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#64748B]">
                            Level 4 required to restore/purge
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "users" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E8F0]">
              <h3 className="text-xs font-semibold text-[#0F172A]">
                Team Members &amp; Clearance Hierarchy
              </h3>
            </div>
            <div className="divide-y divide-[#E2E8F0]">
              {users.map((u) => {
                const badge = CLEARANCE_BADGES[u.clearanceLevel] || CLEARANCE_BADGES[1];
                return (
                  <div
                    key={u.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[#0F172A]">{u.fullName}</span>
                        <span className="text-[11px] font-mono text-[#64748B]">
                          @{u.username}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#64748B]">
                        {u.roleTitle} · {u.email}
                      </p>
                    </div>
                    {permissions.canManageUsers ? (
                      <select
                        value={u.clearanceLevel}
                        onChange={(e) =>
                          handleClearanceChange(u.id, Number(e.target.value))
                        }
                        className={`h-7 px-2 text-[11px] font-medium rounded border ${badge.className}`}
                      >
                        <option value={1}>Level 1 · Data Entry</option>
                        <option value={2}>Level 2 · Surveyor</option>
                        <option value={3}>Level 3 · Manager</option>
                        <option value={4}>Level 4 · Super Admin</option>
                      </select>
                    ) : (
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium rounded border ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-semibold text-[#0F172A]">
              Add Team Member
            </h3>
            {!permissions.canManageUsers ? (
              <p className="text-xs text-[#64748B]">
                Only Level 4 Super Admins can provision users and modify clearance levels.
              </p>
            ) : (
              <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
                <input
                  required
                  placeholder="Full Name"
                  value={newUser.fullName}
                  onChange={(e) =>
                    setNewUser({ ...newUser, fullName: e.target.value })
                  }
                  onBlur={(e) =>
                    setNewUser({ ...newUser, fullName: formatTitleCase(e.target.value) })
                  }
                  className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
                />
                <input
                  required
                  type="email"
                  placeholder="Work / Google Email"
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
                />
                <input
                  required
                  placeholder="Role Title"
                  value={newUser.roleTitle}
                  onChange={(e) =>
                    setNewUser({ ...newUser, roleTitle: e.target.value })
                  }
                  onBlur={(e) =>
                    setNewUser({ ...newUser, roleTitle: formatTitleCase(e.target.value) })
                  }
                  className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
                />
                <input
                  type="password"
                  placeholder="Optional Password (leave blank for Google Sign-In)"
                  value={newUser.password}
                  onChange={(e) =>
                    setNewUser({ ...newUser, password: e.target.value })
                  }
                  className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
                />
                <select
                  value={newUser.clearanceLevel}
                  onChange={(e) =>
                    setNewUser({
                      ...newUser,
                      clearanceLevel: Number(e.target.value),
                    })
                  }
                  className="w-full h-8 px-2 border border-[#E2E8F0] rounded-md bg-white"
                >
                  <option value={1}>Level 1 · Data Entry (No Delete)</option>
                  <option value={2}>Level 2 · Surveyor (No Delete)</option>
                  <option value={3}>Level 3 · Manager (Soft Delete)</option>
                  <option value={4}>Level 4 · Super Admin (Full Purge/Config)</option>
                </select>
                <button
                  type="submit"
                  className="w-full h-8 bg-[#0F172A] hover:bg-slate-800 text-white font-medium rounded-md"
                >
                  Create Account
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === "sla" && (
        <div className="max-w-md bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <h3 className="text-xs font-semibold text-[#0F172A]">
            SLA Turnaround Time (TAT) Thresholds
          </h3>
          <form onSubmit={handleSaveSla} className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] text-[#64748B] mb-1">
                Amber Warning Threshold (Days)
              </label>
              <input
                type="number"
                min="1"
                disabled={!permissions.canConfigureSettings}
                value={amberDays}
                onChange={(e) => setAmberDays(Number(e.target.value))}
                className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#64748B] mb-1">
                Red SLA Breach Threshold (Days)
              </label>
              <input
                type="number"
                min="2"
                disabled={!permissions.canConfigureSettings}
                value={redDays}
                onChange={(e) => setRedDays(Number(e.target.value))}
                className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md tabular-nums"
              />
            </div>
            {permissions.canConfigureSettings ? (
              <button
                type="submit"
                className="h-8 px-4 bg-[#0F172A] hover:bg-slate-800 text-white font-medium rounded-md inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> Save SLA Thresholds
              </button>
            ) : (
              <p className="text-[11px] text-[#64748B]">
                Level 4 Super Admin required to change SLA thresholds.
              </p>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
