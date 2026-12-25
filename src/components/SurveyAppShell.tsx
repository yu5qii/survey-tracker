"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  LayoutDashboard,
  Table2,
  Calendar as CalendarIcon,
  CheckSquare,
  History,
  Settings,
  UserCircle,
  Bell,
  ChevronLeft,
  ChevronRight,
  LogOut,
  ShieldCheck,
  X,
  CheckCircle2,
  Clock,
  ClipboardCheck,
} from "lucide-react";
import type {
  AppNotification,
  CustomFieldDefinition,
  ReportReminder,
  SurveyReportRecord,
  UserPermissions,
  UserProfile,
  UserSummary,
} from "@/types/survey";
import { CLEARANCE_BADGES } from "@/lib/format";
import { AuthGateModal } from "./AuthGateModal";
import { SurveyGridView } from "./SurveyGridView";
import { RecordDetailDrawer } from "./RecordDetailDrawer";
import { ExecutiveSummaryView } from "./ExecutiveSummaryView";
import { CalendarView } from "./CalendarView";
import { ClaimTrackerView } from "./ClaimTrackerView";
import { TasksView } from "./TasksView";
import { AuditBackupsView } from "./AuditBackupsView";
import { AdminSettingsView } from "./AdminSettingsView";
import { ProfileView } from "./ProfileView";
import { DeleteConfirmModal } from "./DeleteConfirmModal";
import { CreateReportModal } from "./CreateReportModal";
import { ExcelImportModal } from "./ExcelImportModal";

type NavView =
  | "grid"
  | "claim_tracker"
  | "summary"
  | "calendar"
  | "tasks"
  | "audit"
  | "settings"
  | "profile";

export function SurveyAppShell() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [permissions, setPermissions] = useState<UserPermissions | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [googleOAuthConfigured, setGoogleOAuthConfigured] = useState(false);

  const [activeView, setActiveView] = useState<NavView>("grid");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Core workspace data
  const [reports, setReports] = useState<SurveyReportRecord[]>([]);
  const [customFields, setCustomFields] = useState<CustomFieldDefinition[]>([]);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [slaThresholds, setSlaThresholds] = useState({ amberDays: 7, redDays: 15 });
  const [globalSearch, setGlobalSearch] = useState("");

  // Drawer & Modals
  const [selectedReportId, setSelectedReportId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    report: SurveyReportRecord;
    mode: "soft" | "hard";
  } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  // Notifications & Due Reminder Popups
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [dueReminders, setDueReminders] = useState<ReportReminder[]>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const [dismissedToastIds, setDismissedToastIds] = useState<string[]>([]);
  const [toastError, setToastError] = useState<string | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    const [repRes, cfRes, usrRes, notifRes] = await Promise.all([
      fetch("/api/reports"),
      fetch("/api/custom-fields"),
      fetch("/api/users"),
      fetch("/api/notifications"),
    ]);

    if (repRes.ok) {
      const rd = await repRes.json();
      setReports(rd.reports || []);
      if (rd.thresholds) setSlaThresholds(rd.thresholds);
    }
    if (cfRes.ok) {
      const cfd = await cfRes.json();
      setCustomFields(cfd.fields || []);
    }
    if (usrRes.ok) {
      const ud = await usrRes.json();
      setUsers(ud.users || []);
    }
    if (notifRes.ok) {
      const nd = await notifRes.json();
      setNotifications(nd.notifications || []);
      setDueReminders(nd.dueReminders || []);
    }
  }, []);

  const didInitSessionRef = useRef(false);

  const loadSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setNeedsSetup(Boolean(data.needsSetup));
        setGoogleOAuthConfigured(Boolean(data.googleOAuthConfigured));
        if (data.authenticated) {
          setUser(data.user);
          setPermissions(data.permissions);
          if (
            data.user?.isProfileComplete === false ||
            (typeof window !== "undefined" &&
              new URLSearchParams(window.location.search).get("view") === "profile")
          ) {
            setActiveView("profile");
          }
          await loadWorkspaceData();
        } else {
          setUser(null);
          setPermissions(null);
        }
      }
    } finally {
      setBooting(false);
    }
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (didInitSessionRef.current) return;
    didInitSessionRef.current = true;
    void loadSession();
  }, [loadSession]);

  // Poll due reminders & notifications every 30s
  const currentUserId = user?.id;
  useEffect(() => {
    if (!currentUserId) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (active && res.ok) {
          const nd = await res.json();
          setNotifications(nd.notifications || []);
          setDueReminders(nd.dueReminders || []);
        }
      } catch {
        // Ignore transient polling errors
      }
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [currentUserId]);

  async function handleInlineUpdate(reportId: number, patch: Record<string, unknown>) {
    setToastError(null);
    const res = await fetch(`/api/reports/${reportId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const d = await res.json();
      setToastError(d.error || "Update failed.");
      return;
    }
    await loadWorkspaceData();
  }

  async function handleConfirmDelete(reason: string) {
    if (!deleteTarget) return;
    const res = await fetch(
      `/api/reports/${deleteTarget.report.id}?mode=${deleteTarget.mode}`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      }
    );
    const d = await res.json();
    if (!res.ok) {
      throw new Error(d.error || "Delete failed.");
    }
    if (selectedReportId === deleteTarget.report.id) {
      setSelectedReportId(null);
    }
    await loadWorkspaceData();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setPermissions(null);
  }

  async function handleMarkAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    await loadWorkspaceData();
  }

  async function handleReminderAction(remId: string, action: "complete" | "dismiss") {
    await fetch(`/api/reminders/${remId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        action === "complete" ? { isCompleted: true } : { isDismissed: true }
      ),
    });
    setDismissedToastIds((prev) => [...prev, remId]);
    await loadWorkspaceData();
  }

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-xs text-[#64748B]">
        Initializing SurveyOps Workspace...
      </div>
    );
  }

  if (!user || !permissions) {
    return (
      <AuthGateModal
        needsSetup={needsSetup}
        googleOAuthConfigured={googleOAuthConfigured}
        onAuthenticated={loadSession}
      />
    );
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const visibleDuePopups = user.notifyInAppPopups
    ? dueReminders.filter((r) => !dismissedToastIds.includes(r.id))
    : [];
  const clearanceBadge = CLEARANCE_BADGES[user.clearanceLevel] || CLEARANCE_BADGES[1];

  const NAV_ITEMS: Array<{ id: NavView; label: string; icon: React.ReactNode }> = [
    { id: "summary", label: "Dashboard / Summary", icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "grid", label: "Survey Grid", icon: <Table2 className="w-4 h-4" /> },
    { id: "claim_tracker", label: "Claim Tracker", icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: "calendar", label: "Calendar", icon: <CalendarIcon className="w-4 h-4" /> },
    { id: "tasks", label: "My Tasks", icon: <CheckSquare className="w-4 h-4" /> },
    { id: "audit", label: "Audit & Backups", icon: <History className="w-4 h-4" /> },
    { id: "settings", label: "Admin / Settings", icon: <Settings className="w-4 h-4" /> },
    { id: "profile", label: "My Profile", icon: <UserCircle className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      {/* Collapsible Left Sidebar */}
      <aside
        className={`sticky top-0 h-screen bg-white border-r border-[#E2E8F0] flex flex-col justify-between transition-all duration-200 shrink-0 ${
          sidebarCollapsed ? "w-16" : "w-56"
        }`}
      >
        <div>
          <div className="h-13 px-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
            {!sidebarCollapsed && (
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-7 w-7 rounded-md bg-[#0F172A] text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="truncate">
                  <p className="text-xs font-bold tracking-tight text-[#0F172A]">
                    SurveyOps
                  </p>
                  <p className="text-[10px] text-[#64748B]">Claims &amp; SLA</p>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="p-1 text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 rounded"
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {sidebarCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          </div>

          <nav className="p-2 space-y-1">
            {NAV_ITEMS.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`w-full h-8.5 px-2.5 rounded-md text-xs font-medium flex items-center gap-2.5 transition ${
                    active
                      ? "bg-[#0F172A] text-white"
                      : "text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
                  }`}
                >
                  <span className="shrink-0">{item.icon}</span>
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-2.5 border-t border-[#E2E8F0] space-y-2">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full h-8 px-2.5 text-xs text-[#64748B] hover:text-rose-700 hover:bg-rose-50 rounded-md flex items-center gap-2"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Topbar */}
        <header className="sticky top-0 z-20 h-13 bg-white/95 backdrop-blur-xs border-b border-[#E2E8F0] px-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h1 className="text-sm font-semibold text-[#0F172A]">
              {NAV_ITEMS.find((i) => i.id === activeView)?.label}
            </h1>
            <span
              className={`hidden sm:inline-flex text-[10px] font-medium px-2 py-0.5 rounded-full border ${clearanceBadge.className}`}
            >
              {clearanceBadge.label}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Notification Bell + Drawer */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((o) => !o)}
                className="relative h-8 w-8 rounded-md border border-[#E2E8F0] bg-white hover:bg-slate-50 flex items-center justify-center text-[#64748B] hover:text-[#0F172A]"
                title="Notifications & Due Reminders"
              >
                <Bell className="w-4 h-4" />
                {(unreadCount > 0 || dueReminders.length > 0) && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount + dueReminders.length}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E2E8F0] rounded-xl shadow-xl z-40 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
                    <span className="text-xs font-semibold text-[#0F172A]">
                      Notifications &amp; Due Reminders
                    </span>
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-[11px] text-blue-600 hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0]">
                    {dueReminders.map((rem) => (
                      <div key={rem.id} className="p-3 bg-amber-50/50 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-amber-800 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> Reminder Due
                          </span>
                          <button
                            type="button"
                            onClick={() => handleReminderAction(rem.id, "complete")}
                            className="text-[10px] text-emerald-700 font-medium hover:underline"
                          >
                            Mark Done
                          </button>
                        </div>
                        <p className="text-[#0F172A]">{rem.title}</p>
                        {rem.report && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReportId(rem.report!.id);
                              setBellOpen(false);
                            }}
                            className="text-[11px] font-mono text-blue-600 hover:underline"
                          >
                            Open {rem.report.reportRefNumber}
                          </button>
                        )}
                      </div>
                    ))}
                    {notifications.length === 0 && dueReminders.length === 0 ? (
                      <p className="p-6 text-center text-xs text-[#64748B]">
                        All caught up.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            if (n.reportId) setSelectedReportId(n.reportId);
                            setBellOpen(false);
                          }}
                          className={`p-3 text-xs cursor-pointer hover:bg-slate-50 ${
                            n.isRead ? "opacity-65" : "bg-blue-50/30"
                          }`}
                        >
                          <p className="font-medium text-[#0F172A]">{n.title}</p>
                          <p className="text-[11px] text-[#64748B] mt-0.5">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setActiveView("profile")}
              className="flex items-center gap-2 text-left hover:bg-slate-50 px-2 py-1 rounded-md"
            >
              <div className="h-7 w-7 rounded-full bg-[#0F172A] text-white text-[11px] font-semibold flex items-center justify-center">
                {user.fullName
                  .split(" ")
                  .map((w) => w[0])
                  .join("")
                  .slice(0, 2)}
              </div>
              <div className="hidden md:block">
                <p className="text-xs font-medium text-[#0F172A] leading-tight">
                  {user.fullName}
                </p>
                <p className="text-[10px] text-[#64748B] leading-tight">
                  {user.roleTitle}
                </p>
              </div>
            </button>
          </div>
        </header>

        {toastError && (
          <div className="mx-5 mt-3 px-4 py-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center justify-between">
            <span>{toastError}</span>
            <button type="button" onClick={() => setToastError(null)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active Workspace View */}
        <main className="flex-1 p-5">
          {activeView === "grid" && (
            <SurveyGridView
              reports={reports}
              customFields={customFields}
              users={users}
              permissions={permissions}
              slaThresholds={slaThresholds}
              globalSearch={globalSearch}
              onGlobalSearchChange={setGlobalSearch}
              onSelectReport={(r) => setSelectedReportId(r.id)}
              onInlineUpdate={handleInlineUpdate}
              onRequestDelete={(report, mode) => setDeleteTarget({ report, mode })}
              onOpenCreate={() => setCreateOpen(true)}
              onOpenImport={() => setImportOpen(true)}
            />
          )}

          {activeView === "claim_tracker" && (
            <ClaimTrackerView
              reports={reports}
              onSelectReport={(r) => setSelectedReportId(r.id)}
              onInlineUpdate={handleInlineUpdate}
            />
          )}

          {activeView === "summary" && <ExecutiveSummaryView />}

          {activeView === "calendar" && (
            <CalendarView
              reports={reports}
              currentUser={user}
              permissions={permissions}
              onSelectReport={(r) => setSelectedReportId(r.id)}
              onReschedule={handleInlineUpdate}
            />
          )}

          {activeView === "tasks" && (
            <TasksView
              currentUser={user}
              reports={reports}
              onSelectReport={(r) => setSelectedReportId(r.id)}
              onRefresh={loadWorkspaceData}
            />
          )}

          {activeView === "audit" && (
            <AuditBackupsView
              permissions={permissions}
              onDataRestored={loadWorkspaceData}
            />
          )}

          {activeView === "settings" && (
            <AdminSettingsView
              permissions={permissions}
              customFields={customFields}
              users={users}
              slaThresholds={slaThresholds}
              onRefreshAll={loadWorkspaceData}
              onRequestDelete={(report, mode) => setDeleteTarget({ report, mode })}
            />
          )}

          {activeView === "profile" && (
            <ProfileView
              user={user}
              googleOAuthConfigured={googleOAuthConfigured}
              onUpdated={loadSession}
            />
          )}
        </main>
      </div>

      {/* Real-Time Due Reminder Toast Popups */}
      {visibleDuePopups.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm w-full">
          {visibleDuePopups.slice(0, 3).map((rem) => (
            <div
              key={rem.id}
              className="bg-white border border-amber-300 shadow-lg rounded-lg p-3.5 text-xs space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-amber-800 flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-amber-600" />
                  Follow-Up Reminder Due
                </span>
                <button
                  type="button"
                  onClick={() => handleReminderAction(rem.id, "dismiss")}
                  className="text-[#64748B] hover:text-[#0F172A]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[#0F172A] font-medium">{rem.title}</p>
              <div className="flex items-center justify-between pt-1">
                {rem.report && (
                  <button
                    type="button"
                    onClick={() => setSelectedReportId(rem.report!.id)}
                    className="text-[11px] font-mono text-blue-600 hover:underline"
                  >
                    {rem.report.reportRefNumber} · {rem.report.vehicleNo}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleReminderAction(rem.id, "complete")}
                  className="h-6 px-2 text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3 h-3" /> Complete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Record Detail Drawer */}
      <RecordDetailDrawer
        reportId={selectedReportId}
        customFields={customFields}
        users={users}
        permissions={permissions}
        onClose={() => setSelectedReportId(null)}
        onUpdated={loadWorkspaceData}
        onRequestDelete={(report, mode) => setDeleteTarget({ report, mode })}
      />

      {/* RBAC Reason-Logged Delete Confirmation Modal */}
      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        mode={deleteTarget?.mode || "soft"}
        targetLabel={
          deleteTarget
            ? `${deleteTarget.report.reportRefNumber} (${deleteTarget.report.vehicleNo})`
            : ""
        }
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Create Survey Report Modal */}
      <CreateReportModal
        open={createOpen}
        users={users}
        customFields={customFields}
        onClose={() => setCreateOpen(false)}
        onCreated={loadWorkspaceData}
      />

      {/* Legacy Excel / CSV Import Modal */}
      <ExcelImportModal
        open={importOpen}
        customFields={customFields}
        onClose={() => setImportOpen(false)}
        onImported={loadWorkspaceData}
      />
    </div>
  );
}
