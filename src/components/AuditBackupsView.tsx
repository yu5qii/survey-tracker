"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  DatabaseBackup,
  Download,
  RotateCcw,
  Mail,
  History,
  Send,
  ShieldAlert,
} from "lucide-react";
import type { AuditLogEntry, BackupRecord, UserPermissions } from "@/types/survey";

interface EmailLogItem {
  id: string;
  recipientEmail: string;
  recipientName: string;
  subject: string;
  htmlBody: string;
  category: string;
  status: string;
  createdAt: string;
}

interface AuditBackupsViewProps {
  permissions: UserPermissions;
  onDataRestored: () => Promise<void>;
}

export function AuditBackupsView({
  permissions,
  onDataRestored,
}: AuditBackupsViewProps) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLogItem[]>([]);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [sendingDigest, setSendingDigest] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [previewEmail, setPreviewEmail] = useState<EmailLogItem | null>(null);

  const loadAll = useCallback(async () => {
    const auditRes = await fetch("/api/audit");
    if (auditRes.ok) {
      const d = await auditRes.json();
      setLogs(d.logs || []);
      setEmailLogs(d.emailLogs || []);
    }
    if (permissions.canTriggerBackup) {
      const bRes = await fetch("/api/backups");
      if (bRes.ok) {
        const bd = await bRes.json();
        setBackups(bd.backups || []);
      }
    }
  }, [permissions.canTriggerBackup]);

  useEffect(() => {
    let active = true;
    fetch("/api/audit")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) {
          setLogs(d.logs || []);
          setEmailLogs(d.emailLogs || []);
        }
      });
    if (permissions.canTriggerBackup) {
      fetch("/api/backups")
        .then((r) => (r.ok ? r.json() : null))
        .then((bd) => {
          if (active && bd) setBackups(bd.backups || []);
        });
    }
    return () => {
      active = false;
    };
  }, [permissions.canTriggerBackup]);

  async function handleCreateBackup() {
    setCreatingBackup(true);
    setBanner(null);
    try {
      const res = await fetch("/api/backups", { method: "POST" });
      if (res.ok) {
        setBanner("Snapshot created (.json + .xlsx) and saved to backup history.");
        await loadAll();
      } else {
        const d = await res.json();
        setBanner(d.error || "Failed to create backup.");
      }
    } finally {
      setCreatingBackup(false);
    }
  }

  async function handleRestoreBackup(backupId: string, filename: string) {
    if (
      !window.confirm(
        `Restore survey records and custom fields from ${filename}? Existing records with matching Ref # will be updated.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/backups/${backupId}/restore`, {
      method: "POST",
    });
    const d = await res.json();
    if (res.ok) {
      setBanner(`Restored ${d.restoredCount} records from ${d.filename}.`);
      await loadAll();
      await onDataRestored();
    } else {
      setBanner(d.error || "Restore failed.");
    }
  }

  async function handleRunEmailDigest() {
    setSendingDigest(true);
    setBanner(null);
    try {
      const res = await fetch("/api/email-digest", { method: "POST" });
      const d = await res.json();
      if (res.ok) {
        setBanner(
          `Processed daily digest for ${d.sentCount} recipient(s): ${
            d.recipients.join(", ") || "no pending alerts"
          }.`
        );
        await loadAll();
      } else {
        setBanner(d.error || "Digest run failed.");
      }
    } finally {
      setSendingDigest(false);
    }
  }

  return (
    <div className="space-y-5">
      {banner && (
        <div className="px-4 py-2.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800">
          {banner}
        </div>
      )}

      {/* Database Backups Section */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <DatabaseBackup className="w-4 h-4 text-[#0F172A]" />
              Database Snapshots &amp; Point-in-Time Backups
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Nightly automated cron at 02:00 AM + on-demand .json &amp; .xlsx archives.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {permissions.canTriggerBackup ? (
              <>
                <button
                  type="button"
                  disabled={sendingDigest}
                  onClick={handleRunEmailDigest}
                  className="h-8 px-3 text-xs font-medium text-[#0F172A] bg-white hover:bg-slate-50 border border-[#E2E8F0] rounded-md flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5 text-[#64748B]" />
                  {sendingDigest ? "Sending..." : "Run Email Digest Now"}
                </button>
                <button
                  type="button"
                  disabled={creatingBackup}
                  onClick={handleCreateBackup}
                  className="h-8 px-3 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md flex items-center gap-1.5"
                >
                  <DatabaseBackup className="w-3.5 h-3.5" />
                  {creatingBackup ? "Snapshotting..." : "Create Backup Now"}
                </button>
              </>
            ) : (
              <span className="text-[11px] text-[#64748B] flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                Level 3 Manager+ required to manage backups
              </span>
            )}
          </div>
        </div>

        {permissions.canTriggerBackup && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                <tr>
                  <th className="px-4 py-2 font-semibold">Snapshot File</th>
                  <th className="px-4 py-2 font-semibold">Trigger</th>
                  <th className="px-4 py-2 font-semibold text-right">Records</th>
                  <th className="px-4 py-2 font-semibold text-right">Size</th>
                  <th className="px-4 py-2 font-semibold">Created</th>
                  <th className="px-4 py-2 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {backups.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-[#64748B]">
                      No snapshots recorded yet. Click &ldquo;Create Backup Now&rdquo; to generate one.
                    </td>
                  </tr>
                ) : (
                  backups.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-mono text-[#0F172A]">{b.filename}</td>
                      <td className="px-4 py-2">
                        <span className="px-1.5 py-0.5 text-[10px] font-medium bg-slate-100 border border-[#E2E8F0] rounded">
                          {b.triggerType}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">
                        {b.recordCount}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-[#64748B]">
                        {(b.fileSizeBytes / 1024).toFixed(1)} KB
                      </td>
                      <td className="px-4 py-2 text-[#64748B] tabular-nums">
                        {new Date(b.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={`/api/backups/${b.id}/download?format=json`}
                            className="h-6 px-2 text-[11px] border border-[#E2E8F0] rounded hover:bg-slate-100 inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" /> JSON
                          </a>
                          <a
                            href={`/api/backups/${b.id}/download?format=xlsx`}
                            className="h-6 px-2 text-[11px] border border-[#E2E8F0] rounded hover:bg-slate-100 inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" /> XLSX
                          </a>
                          {permissions.canRestoreBackup && (
                            <button
                              type="button"
                              onClick={() => handleRestoreBackup(b.id, b.filename)}
                              className="h-6 px-2 text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" /> Restore
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Automated Email Digests Log */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <Mail className="w-4 h-4 text-blue-600" />
              Automated Email Digest Log
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Daily 08:00 AM digest for overdue TAT, 24h upcoming surveys, and @mentions.
            </p>
          </div>
        </div>
        <div className="divide-y divide-[#E2E8F0] max-h-56 overflow-y-auto">
          {emailLogs.length === 0 ? (
            <p className="p-4 text-xs text-[#64748B] text-center">
              No digest emails dispatched yet. Click &ldquo;Run Email Digest Now&rdquo; to test.
            </p>
          ) : (
            emailLogs.map((em) => (
              <div
                key={em.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[#0F172A] truncate">{em.subject}</p>
                  <p className="text-[11px] text-[#64748B]">
                    To: {em.recipientName} ({em.recipientEmail}) ·{" "}
                    {new Date(em.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 border border-[#E2E8F0]">
                    {em.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewEmail(em)}
                    className="text-[11px] text-blue-600 hover:underline"
                  >
                    Preview HTML
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* System Audit Trail */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0]">
          <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
            <History className="w-4 h-4 text-[#64748B]" />
            System Audit Trail
          </h3>
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-2 font-semibold">Timestamp</th>
                <th className="px-4 py-2 font-semibold">Actor</th>
                <th className="px-4 py-2 font-semibold">Action</th>
                <th className="px-4 py-2 font-semibold">Summary</th>
                <th className="px-4 py-2 font-semibold">Audit Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2 font-mono tabular-nums text-[11px] text-[#64748B] whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-2 font-medium text-[#0F172A] whitespace-nowrap">
                    {log.actorName}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    <span className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 border border-[#E2E8F0] rounded">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-[#0F172A]">{log.summary}</td>
                  <td className="px-4 py-2 text-rose-700">{log.reason || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Email HTML Preview Modal */}
      {previewEmail && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-xl border border-[#E2E8F0] shadow-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0F172A]">
                {previewEmail.subject}
              </span>
              <button
                type="button"
                onClick={() => setPreviewEmail(null)}
                className="text-xs text-[#64748B] hover:text-[#0F172A]"
              >
                Close
              </button>
            </div>
            <div
              className="p-4 max-h-[70vh] overflow-y-auto bg-[#F8FAFC]"
              dangerouslySetInnerHTML={{ __html: previewEmail.htmlBody }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
