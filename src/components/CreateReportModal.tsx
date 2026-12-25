"use client";

import React, { useState } from "react";
import { X, Plus } from "lucide-react";
import type { CustomFieldDefinition, UserSummary, ReportStatus } from "@/types/survey";
import { formatIdentifier, formatTitleCase } from "@/lib/textFormat";

interface CreateReportModalProps {
  open: boolean;
  users: UserSummary[];
  customFields: CustomFieldDefinition[];
  onClose: () => void;
  onCreated: () => Promise<void>;
}

export function CreateReportModal({
  open,
  users,
  customFields,
  onClose,
  onCreated,
}: CreateReportModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    reportRefNumber: "",
    vehicleNo: "",
    insuredName: "",
    insuredPhoneNo: "",
    dateOfAssignment: today,
    makeOfVehicle: "",
    garageName: "",
    claimNumber: "",
    insuranceCompany: "National Insurance Co.",
    dateOfSurvey: "",
    statusOfReport: "PENDING" as ReportStatus,
    surveyFees: "4500",
    reportSubmitDate: "",
    additionalInfo: "",
    isUrgentFlag: false,
    assignedToUserId: "",
  });
  const [customValues, setCustomValues] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const formattedForm = {
      ...form,
      reportRefNumber: formatIdentifier(form.reportRefNumber),
      vehicleNo: formatIdentifier(form.vehicleNo),
      claimNumber: form.claimNumber ? formatIdentifier(form.claimNumber) : "",
      insuredName: formatTitleCase(form.insuredName),
      makeOfVehicle: formatTitleCase(form.makeOfVehicle),
      garageName: formatTitleCase(form.garageName),
      insuranceCompany: formatTitleCase(form.insuranceCompany),
      additionalInfo: form.additionalInfo ? formatTitleCase(form.additionalInfo) : "",
    };
    setForm(formattedForm);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formattedForm,
          surveyFees: Number(formattedForm.surveyFees || 0),
          customFields: customValues,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create report.");
        return;
      }
      await onCreated();
      onClose();
    } catch {
      setError("Network error creating report.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            New Vehicle Survey Assignment
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-[#64748B] hover:text-[#0F172A] p-1 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Report Ref # *
              </label>
              <input
                required
                placeholder="e.g. NIC26-801"
                value={form.reportRefNumber}
                onChange={(e) => setForm({ ...form, reportRefNumber: e.target.value })}
                onBlur={(e) =>
                  setForm({ ...form, reportRefNumber: formatIdentifier(e.target.value) })
                }
                className="w-full h-8 px-2.5 text-xs font-mono border border-[#E2E8F0] rounded-md uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Vehicle No *
              </label>
              <input
                required
                placeholder="e.g. DL1CR6529"
                value={form.vehicleNo}
                onChange={(e) => setForm({ ...form, vehicleNo: e.target.value })}
                onBlur={(e) =>
                  setForm({ ...form, vehicleNo: formatIdentifier(e.target.value) })
                }
                className="w-full h-8 px-2.5 text-xs font-mono border border-[#E2E8F0] rounded-md uppercase"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Date of Assignment *
              </label>
              <input
                type="date"
                required
                value={form.dateOfAssignment}
                onChange={(e) => setForm({ ...form, dateOfAssignment: e.target.value })}
                className="w-full h-8 px-2.5 text-xs tabular-nums border border-[#E2E8F0] rounded-md"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Insured Name *
              </label>
              <input
                required
                placeholder="Ashutosh Kumar"
                value={form.insuredName}
                onChange={(e) => setForm({ ...form, insuredName: e.target.value })}
                onBlur={(e) =>
                  setForm({ ...form, insuredName: formatTitleCase(e.target.value) })
                }
                className="w-full h-8 px-2.5 text-xs border border-[#E2E8F0] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Insured Phone
              </label>
              <input
                placeholder="9810456712"
                value={form.insuredPhoneNo}
                onChange={(e) => setForm({ ...form, insuredPhoneNo: e.target.value })}
                className="w-full h-8 px-2.5 text-xs font-mono border border-[#E2E8F0] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Make of Vehicle *
              </label>
              <input
                required
                placeholder="Maruti Wagon R"
                value={form.makeOfVehicle}
                onChange={(e) => setForm({ ...form, makeOfVehicle: e.target.value })}
                onBlur={(e) =>
                  setForm({ ...form, makeOfVehicle: formatTitleCase(e.target.value) })
                }
                className="w-full h-8 px-2.5 text-xs border border-[#E2E8F0] rounded-md"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Garage / Workshop *
              </label>
              <input
                required
                placeholder="Rana Motors"
                value={form.garageName}
                onChange={(e) => setForm({ ...form, garageName: e.target.value })}
                onBlur={(e) =>
                  setForm({ ...form, garageName: formatTitleCase(e.target.value) })
                }
                className="w-full h-8 px-2.5 text-xs border border-[#E2E8F0] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Insurance Company *
              </label>
              <input
                required
                value={form.insuranceCompany}
                onChange={(e) => setForm({ ...form, insuranceCompany: e.target.value })}
                onBlur={(e) =>
                  setForm({ ...form, insuranceCompany: formatTitleCase(e.target.value) })
                }
                className="w-full h-8 px-2.5 text-xs border border-[#E2E8F0] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Claim # / Ref Contact
              </label>
              <input
                placeholder="NIC-CLM-88412"
                value={form.claimNumber}
                onChange={(e) => setForm({ ...form, claimNumber: e.target.value })}
                onBlur={(e) =>
                  setForm({ ...form, claimNumber: formatIdentifier(e.target.value) })
                }
                className="w-full h-8 px-2.5 text-xs font-mono border border-[#E2E8F0] rounded-md uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Date of Survey
              </label>
              <input
                type="date"
                value={form.dateOfSurvey}
                onChange={(e) => setForm({ ...form, dateOfSurvey: e.target.value })}
                className="w-full h-8 px-2.5 text-xs tabular-nums border border-[#E2E8F0] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Status
              </label>
              <select
                value={form.statusOfReport}
                onChange={(e) =>
                  setForm({ ...form, statusOfReport: e.target.value as ReportStatus })
                }
                className="w-full h-8 px-2 text-xs border border-[#E2E8F0] rounded-md bg-white"
              >
                <option value="PENDING">Pending</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="SURVEY_DONE">Survey Done</option>
                <option value="COMPLETED">Completed</option>
                <option value="ON_HOLD">On Hold</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Survey Fees (INR)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.surveyFees}
                onChange={(e) => setForm({ ...form, surveyFees: e.target.value })}
                className="w-full h-8 px-2.5 text-xs tabular-nums border border-[#E2E8F0] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                Assigned Surveyor
              </label>
              <select
                value={form.assignedToUserId}
                onChange={(e) => setForm({ ...form, assignedToUserId: e.target.value })}
                className="w-full h-8 px-2 text-xs border border-[#E2E8F0] rounded-md bg-white"
              >
                <option value="">Auto-assign to me</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} (L{u.clearanceLevel})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {customFields.length > 0 && (
            <div className="pt-2 border-t border-[#E2E8F0]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-2">
                Custom Fields
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {customFields.map((cf) => (
                  <div key={cf.id}>
                    <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                      {cf.label} {cf.isRequired ? "*" : ""}
                    </label>
                    {cf.fieldType === "DROPDOWN" ? (
                      <select
                        required={cf.isRequired}
                        value={String(customValues[cf.key] ?? "")}
                        onChange={(e) =>
                          setCustomValues({ ...customValues, [cf.key]: e.target.value })
                        }
                        className="w-full h-8 px-2 text-xs border border-[#E2E8F0] rounded-md bg-white"
                      >
                        <option value="">Select...</option>
                        {cf.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : cf.fieldType === "CHECKBOX" ? (
                      <label className="flex items-center gap-2 h-8 text-xs text-[#0F172A]">
                        <input
                          type="checkbox"
                          checked={Boolean(customValues[cf.key])}
                          onChange={(e) =>
                            setCustomValues({ ...customValues, [cf.key]: e.target.checked })
                          }
                          className="rounded border-slate-300"
                        />
                        Yes / Verified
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
                        required={cf.isRequired}
                        value={String(customValues[cf.key] ?? "")}
                        onChange={(e) =>
                          setCustomValues({ ...customValues, [cf.key]: e.target.value })
                        }
                        className="w-full h-8 px-2.5 text-xs border border-[#E2E8F0] rounded-md"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium text-[#64748B]">
                Additional Info / Legacy Notes
              </label>
              <label className="flex items-center gap-1.5 text-xs text-rose-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isUrgentFlag}
                  onChange={(e) => setForm({ ...form, isUrgentFlag: e.target.checked })}
                  className="rounded border-rose-300"
                />
                Flag as Urgent Red Highlight
              </label>
            </div>
            <textarea
              rows={2}
              value={form.additionalInfo}
              onChange={(e) => setForm({ ...form, additionalInfo: e.target.value })}
              placeholder="Pending bills, garage escalation, salvage remarks..."
              className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 text-xs font-medium text-[#64748B] border border-[#E2E8F0] rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-8 px-4 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md flex items-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {saving ? "Saving..." : "Create Survey Report"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
