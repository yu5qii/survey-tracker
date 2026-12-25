"use client";

import React from "react";
import { CheckSquare, Clock, PanelRightOpen, AlertTriangle } from "lucide-react";
import type { SurveyReportRecord, UserProfile } from "@/types/survey";
import { STATUS_CONFIG, formatDateShort } from "@/lib/format";

interface TasksViewProps {
  currentUser: UserProfile;
  reports: SurveyReportRecord[];
  onSelectReport: (report: SurveyReportRecord) => void;
  onRefresh: () => Promise<void>;
}

export function TasksView({
  currentUser,
  reports,
  onSelectReport,
  onRefresh,
}: TasksViewProps) {
  const myReports = reports.filter((r) => r.assignedToUserId === currentUser.id);
  const openTasks = myReports.filter((r) => r.statusOfReport !== "COMPLETED");

  async function toggleChecklist(reportId: number, itemId: string, completed: boolean) {
    await fetch(`/api/reports/${reportId}/checklists`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, completed }),
    });
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            My Assigned Survey Tasks
          </h2>
          <p className="text-xs text-[#64748B]">
            {openTasks.length} active surveys and pending field checklists assigned to{" "}
            {currentUser.fullName}.
          </p>
        </div>
      </div>

      {myReports.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-10 text-center text-xs text-[#64748B]">
          No survey reports are currently assigned to you.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {myReports.map((r) => {
            const cfg = STATUS_CONFIG[r.statusOfReport];
            const doneCount = r.checklists.filter((c) => c.completed).length;
            return (
              <div
                key={r.id}
                className={`bg-white border rounded-lg p-4 space-y-3 ${
                  r.slaSeverity === "BREACH"
                    ? "border-rose-300 bg-rose-50/20"
                    : r.slaSeverity === "WARNING"
                    ? "border-amber-300 bg-amber-50/20"
                    : "border-[#E2E8F0]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#0F172A]">
                        {r.reportRefNumber}
                      </span>
                      <span className="font-mono text-xs text-[#64748B]">
                        {r.vehicleNo}
                      </span>
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${cfg.bg} ${cfg.text} ${cfg.border}`}
                      >
                        {cfg.label}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#0F172A] mt-1">
                      {r.insuredName} · {r.makeOfVehicle}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {r.garageName} · {r.insuranceCompany}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectReport(r)}
                    className="h-7 px-2.5 text-xs font-medium text-[#0F172A] bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] rounded-md flex items-center gap-1"
                  >
                    Open
                    <PanelRightOpen className="w-3 h-3" />
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#64748B] pt-1 border-t border-[#E2E8F0]">
                  <span className="flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3" />
                    Assigned {formatDateShort(r.dateOfAssignment)} · TAT {r.tat}d
                  </span>
                  {r.slaSeverity === "BREACH" && (
                    <span className="text-rose-700 font-medium flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> SLA Breach
                    </span>
                  )}
                  <span className="flex items-center gap-1 tabular-nums">
                    <CheckSquare className="w-3 h-3" />
                    {doneCount}/{r.checklists.length} steps
                  </span>
                </div>

                <div className="space-y-1.5">
                  {r.checklists.map((item) => (
                    <label
                      key={item.id}
                      className="flex items-center justify-between px-2.5 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded text-xs cursor-pointer hover:bg-slate-100/70"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={item.completed}
                          onChange={(e) =>
                            toggleChecklist(r.id, item.id, e.target.checked)
                          }
                          className="rounded border-slate-300"
                        />
                        <span
                          className={
                            item.completed
                              ? "line-through text-[#64748B]"
                              : "text-[#0F172A]"
                          }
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
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
