"use client";

import React, { useState } from "react";
import { signIn } from "next-auth/react";
import {
  Save,
  UserCircle2,
  Bell,
  Send,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

function GoogleLogo({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}
import type { UserProfile } from "@/types/survey";
import { CLEARANCE_BADGES } from "@/lib/format";
import { formatTitleCase } from "@/lib/textFormat";

interface ProfileViewProps {
  user: UserProfile;
  googleOAuthConfigured: boolean;
  onUpdated: () => Promise<void>;
}

export function ProfileView({
  user,
  googleOAuthConfigured,
  onUpdated,
}: ProfileViewProps) {
  const [form, setForm] = useState({
    fullName: user.fullName,
    roleTitle: user.roleTitle,
    phone: user.phone || "",
    avatarUrl: user.avatarUrl || "",
    notifyOverdueEmail: user.notifyOverdueEmail,
    notifyUpcomingEmail: user.notifyUpcomingEmail,
    notifyMentionsEmail: user.notifyMentionsEmail,
    notifyInAppPopups: user.notifyInAppPopups,
  });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [testingEmail, setTestingEmail] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const badge = CLEARANCE_BADGES[user.clearanceLevel] || CLEARANCE_BADGES[1];

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    const formatted = {
      ...form,
      fullName: formatTitleCase(form.fullName),
      roleTitle: formatTitleCase(form.roleTitle),
    };
    setForm(formatted);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formatted),
      });
      if (res.ok) {
        setSavedMsg("Profile and notification preferences saved.");
        await onUpdated();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleConnectGoogle() {
    if (!googleOAuthConfigured) {
      setTestEmailResult({
        ok: false,
        message:
          "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env before connecting Google OAuth.",
      });
      return;
    }
    await signIn("google", { callbackUrl: "/?view=profile" });
  }

  async function handleTestGmailDelivery() {
    setTestingEmail(true);
    setTestEmailResult(null);
    try {
      const res = await fetch("/api/reminders/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: user.googleEmail || user.email }),
      });
      const d = await res.json();
      if (d.ok) {
        setTestEmailResult({
          ok: true,
          message: `Test email sent to ${d.recipient} (${d.status}).`,
        });
      } else {
        setTestEmailResult({
          ok: false,
          message: d.error
            ? `Delivery status ${d.status}: ${d.error}`
            : `Email logged with status ${d.status} (connect Google Account to send live via Gmail API).`,
        });
      }
    } finally {
      setTestingEmail(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h2 className="text-base font-semibold text-[#0F172A]">
          My Profile &amp; Notification Preferences
        </h2>
        <p className="text-xs text-[#64748B]">
          Customize your profile, Google Gmail reminder integration, and alert preferences.
        </p>
      </div>

      {user.isProfileComplete === false && (
        <div className="px-4 py-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800">
          Welcome! Please verify your Full Name, Phone, Role Title, and Notification Preferences below, then click <strong>Save Preferences</strong>.
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-5"
      >
        <div className="flex items-center gap-4 pb-4 border-b border-[#E2E8F0]">
          <div className="h-14 w-14 rounded-full bg-slate-100 border border-[#E2E8F0] flex items-center justify-center text-lg font-bold text-[#0F172A] overflow-hidden">
            {form.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.avatarUrl} alt={form.fullName} className="h-full w-full object-cover" />
            ) : (
              <UserCircle2 className="w-8 h-8 text-[#64748B]" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">{user.fullName}</h3>
              <span className={`text-[10px] font-medium px-2 py-0.5 rounded border ${badge.className}`}>
                {badge.label}
              </span>
            </div>
            <p className="text-xs text-[#64748B] font-mono mt-0.5">
              {user.email} · @{user.username}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[11px] text-[#64748B] mb-1">Full Name</label>
            <input
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              onBlur={(e) => setForm({ ...form, fullName: formatTitleCase(e.target.value) })}
              className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#64748B] mb-1">Role Title</label>
            <input
              required
              value={form.roleTitle}
              onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
              onBlur={(e) => setForm({ ...form, roleTitle: formatTitleCase(e.target.value) })}
              className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#64748B] mb-1">Phone Number</label>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full h-8 px-2.5 font-mono border border-[#E2E8F0] rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#64748B] mb-1">Avatar Image URL</label>
            <input
              placeholder="https://..."
              value={form.avatarUrl}
              onChange={(e) => setForm({ ...form, avatarUrl: e.target.value })}
              className="w-full h-8 px-2.5 border border-[#E2E8F0] rounded-md"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
          <h4 className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5 text-[#64748B]" />
            Alert &amp; Digest Preferences
          </h4>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.notifyOverdueEmail}
              onChange={(e) =>
                setForm({ ...form, notifyOverdueEmail: e.target.checked })
              }
            />
            Daily email digest for overdue surveys exceeding target TAT
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.notifyUpcomingEmail}
              onChange={(e) =>
                setForm({ ...form, notifyUpcomingEmail: e.target.checked })
              }
            />
            Email alert for scheduled surveys in the next 24 hours
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.notifyMentionsEmail}
              onChange={(e) =>
                setForm({ ...form, notifyMentionsEmail: e.target.checked })
              }
            />
            Email &amp; notification alert for newly assigned tasks or @mentions
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.notifyInAppPopups}
              onChange={(e) =>
                setForm({ ...form, notifyInAppPopups: e.target.checked })
              }
            />
            Show real-time browser toast popups when follow-up reminders are due
          </label>
        </div>

        {savedMsg && (
          <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800">
            {savedMsg}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="h-8 px-4 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-medium rounded-md flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? "Saving..." : "Save Preferences"}
          </button>
        </div>
      </form>

      {/* Connected Google Account & Gmail Reminder Integration */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-semibold text-[#0F172A] flex items-center gap-2">
              <GoogleLogo className="w-4 h-4" />
              Google Account &amp; Gmail Reminder Delivery
            </h3>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              Connect your Google Account (<code className="font-mono">gmail.send</code>) to dispatch survey reminders directly via Gmail API.
            </p>
          </div>

          {user.gmailConnected ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Connected: {user.googleEmail || user.email}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              <AlertCircle className="w-3.5 h-3.5" />
              Not Connected
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleConnectGoogle}
            className="h-8 px-3 text-xs font-medium text-[#0F172A] bg-white hover:bg-slate-50 border border-[#E2E8F0] rounded-md flex items-center gap-1.5"
          >
            <GoogleLogo className="w-3.5 h-3.5" />
            {user.gmailConnected ? "Reconnect Google Account" : "Connect Google Account"}
          </button>

          <button
            type="button"
            disabled={testingEmail}
            onClick={handleTestGmailDelivery}
            className="h-8 px-3 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md flex items-center gap-1.5 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {testingEmail ? "Sending Test..." : "Test Email Delivery"}
          </button>
        </div>

        {testEmailResult && (
          <div
            className={`px-3 py-2 rounded text-xs border ${
              testEmailResult.ok
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-amber-50 border-amber-200 text-amber-800"
            }`}
          >
            {testEmailResult.message}
          </div>
        )}
      </div>
    </div>
  );
}
