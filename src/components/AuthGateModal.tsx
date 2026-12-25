"use client";

import React, { useState } from "react";
import { signIn } from "next-auth/react";
import { ShieldCheck, Lock, ArrowRight, Sparkles } from "lucide-react";
import { formatTitleCase } from "@/lib/textFormat";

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

interface AuthGateModalProps {
  needsSetup: boolean;
  googleOAuthConfigured: boolean;
  onAuthenticated: () => Promise<void>;
}

export function AuthGateModal({
  needsSetup,
  googleOAuthConfigured,
  onAuthenticated,
}: AuthGateModalProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [roleTitle, setRoleTitle] = useState("Super Admin");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleGoogleSignIn() {
    setError(null);
    if (!googleOAuthConfigured) {
      setError(
        "Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured in .env yet."
      );
      return;
    }
    setLoading(true);
    await signIn("google", { callbackUrl: "/" });
  }

  async function extractApiError(res: Response, fallback: string): Promise<string> {
    const statusLabel = res.statusText
      ? `HTTP ${res.status} ${res.statusText}`
      : `HTTP ${res.status}`;
    const contentType = res.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      try {
        const data = (await res.json()) as { error?: unknown; message?: unknown };
        const apiMessage =
          typeof data?.error === "string" && data.error.trim()
            ? data.error.trim()
            : typeof data?.message === "string" && data.message.trim()
              ? data.message.trim()
              : null;

        if (apiMessage) {
          return res.status >= 500
            ? `${apiMessage} (${statusLabel})`
            : apiMessage;
        }
      } catch {
        return `${fallback} (${statusLabel})`;
      }
    } else {
      try {
        const text = (await res.text()).trim();
        if (text && !text.startsWith("<")) {
          const snippet = text.length > 180 ? `${text.slice(0, 180)}...` : text;
          return `${snippet} (${statusLabel})`;
        }
      } catch {
        // Fall back to status-based message below
      }
    }

    return res.status >= 500
      ? `Server error (${statusLabel}). Please check server logs.`
      : `${fallback} (${statusLabel})`;
  }

  async function submitAuthRequest(
    url: string,
    payload: Record<string, unknown>,
    fallbackError: string,
    networkErrorMessage: string
  ) {
    setError(null);
    setLoading(true);
    try {
      let res: Response;
      try {
        res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } catch {
        setError(networkErrorMessage);
        return;
      }

      if (!res.ok) {
        const message = await extractApiError(res, fallbackError);
        setError(message);
        return;
      }

      try {
        await onAuthenticated();
      } catch {
        setError(
          "Authentication succeeded, but failed to load your workspace session. Please refresh the page."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleInitialSetup(e: React.FormEvent) {
    e.preventDefault();
    await submitAuthRequest(
      "/api/auth/setup",
      {
        fullName: formatTitleCase(fullName),
        roleTitle: formatTitleCase(roleTitle),
        email,
        phone,
        password,
      },
      "Super Admin setup failed.",
      "Unable to reach the server during initial setup. Check your connection and try again."
    );
  }

  async function handleCredentialLogin(e: React.FormEvent) {
    e.preventDefault();
    await submitAuthRequest(
      "/api/auth/login",
      { email, password },
      "Sign in failed.",
      "Unable to reach the server while signing in. Check your connection and try again."
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl shadow-sm p-8 space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-[#0F172A] text-white flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-[#0F172A] tracking-tight">
              SurveyOps Enterprise
            </h1>
            <p className="text-xs text-[#64748B]">
              Motor Insurance Survey &amp; Claim Tracker
            </p>
          </div>
        </div>

        {needsSetup ? (
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              <Sparkles className="w-3 h-3" /> Initial Super Admin Setup
            </div>
            <h2 className="text-lg font-semibold text-[#0F172A]">
              Claim Level 4: Super Admin
            </h2>
            <p className="text-xs text-[#64748B]">
              No user profiles exist in the database yet. Sign in with Google or create the initial Super Admin account below.
            </p>
          </div>
        ) : (
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A] mb-1">
              Sign in to workspace
            </h2>
            <p className="text-xs text-[#64748B]">
              Sign in with your Google account (enables Gmail reminders) or your team email &amp; password.
            </p>
          </div>
        )}

        {error && (
          <div className="px-3 py-2 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={handleGoogleSignIn}
          className="w-full h-9.5 px-3 bg-white hover:bg-slate-50 border border-[#E2E8F0] text-[#0F172A] text-xs font-medium rounded-md flex items-center justify-center gap-2 transition disabled:opacity-50"
        >
          <GoogleLogo className="w-4 h-4" />
          {needsSetup
            ? "Sign in with Google & Claim Super Admin"
            : "Continue with Google (Gmail Enabled)"}
        </button>

        {!googleOAuthConfigured && (
          <p className="text-[11px] text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2.5 py-2">
            Add <code className="font-mono">GOOGLE_CLIENT_ID</code> and{" "}
            <code className="font-mono">GOOGLE_CLIENT_SECRET</code> in{" "}
            <code className="font-mono">.env</code> to enable Google OAuth &amp; Gmail API delivery.
          </p>
        )}

        <div className="relative flex items-center py-1">
          <div className="grow border-t border-[#E2E8F0]" />
          <span className="shrink mx-3 text-[10px] uppercase tracking-wider text-[#64748B]">
            {needsSetup ? "Or Initialize Locally" : "Or Sign In With Email"}
          </span>
          <div className="grow border-t border-[#E2E8F0]" />
        </div>

        {needsSetup ? (
          <form onSubmit={handleInitialSetup} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1">
                Full Name *
              </label>
              <input
                required
                placeholder="e.g., Rajesh Sharma"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                onBlur={(e) => setFullName(formatTitleCase(e.target.value))}
                className="w-full h-9 px-3 text-xs border border-[#E2E8F0] rounded-md"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Role Title
                </label>
                <input
                  required
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  onBlur={(e) => setRoleTitle(formatTitleCase(e.target.value))}
                  className="w-full h-9 px-3 text-xs border border-[#E2E8F0] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Phone
                </label>
                <input
                  placeholder="+91 98..."
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full h-9 px-3 text-xs font-mono border border-[#E2E8F0] rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1">
                Admin Email *
              </label>
              <input
                type="email"
                required
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-9 px-3 text-xs border border-[#E2E8F0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1">
                Password (min 6 chars) *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-9 px-3 text-xs border border-[#E2E8F0] rounded-md"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-9 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-medium rounded-md flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              {loading ? "Initializing..." : "Create Super Admin (Level 4)"}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleCredentialLogin} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1">
                Work Email
              </label>
              <input
                type="email"
                required
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-white border border-[#E2E8F0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-[#E2E8F0] rounded-md"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-9 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-medium rounded-md flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              {loading ? "Signing in..." : "Sign in"}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
