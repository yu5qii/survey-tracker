"use client";

import React, { useState } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";

interface DeleteConfirmModalProps {
  open: boolean;
  mode: "soft" | "hard";
  targetLabel: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

export function DeleteConfirmModal({
  open,
  mode,
  targetLabel,
  onClose,
  onConfirm,
}: DeleteConfirmModalProps) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (reason.trim().length < 3) {
      setError("Please enter an audit reason (at least 3 characters).");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm(reason.trim());
      setReason("");
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Deletion failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-md bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              {mode === "hard" ? "Permanent Purge Confirmation" : "Move Report to Trash"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#64748B] hover:text-[#0F172A] p-1 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-[#64748B] leading-relaxed">
            {mode === "hard" ? (
              <>
                You are about to <strong className="text-rose-700">permanently delete</strong>{" "}
                <span className="font-mono font-medium text-[#0F172A]">{targetLabel}</span>.
                This cannot be undone and removes all linked notes and checklists.
              </>
            ) : (
              <>
                You are archiving{" "}
                <span className="font-mono font-medium text-[#0F172A]">{targetLabel}</span>{" "}
                into the Trash bin. Only Level 4 Super Admins can restore or purge archived records.
              </>
            )}
          </p>

          <div>
            <label className="block text-xs font-medium text-[#0F172A] mb-1.5">
              Mandatory Audit Reason <span className="text-rose-600">*</span>
            </label>
            <textarea
              rows={3}
              required
              placeholder="e.g., Duplicate entry logged under nic19-631, or claim withdrawn by insurer..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded-md focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400"
            />
          </div>

          {error && (
            <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 text-xs font-medium text-[#64748B] hover:text-[#0F172A] bg-white border border-[#E2E8F0] rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-8 px-3.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-md flex items-center gap-1.5 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {submitting
                ? "Processing..."
                : mode === "hard"
                ? "Permanently Purge"
                : "Archive to Trash"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
