import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/rbac";
import { dispatchHtmlEmail } from "@/lib/email";

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => ({}));
  const targetEmail = String(body.to || auth.user.googleEmail || auth.user.email).trim();

  const html = `
    <div style="font-family: Inter, Arial, sans-serif; color: #0F172A; max-width: 560px; margin: 0 auto; border: 1px solid #E2E8F0; border-radius: 8px; padding: 20px; background: #FFFFFF;">
      <h2 style="margin: 0 0 8px; font-size: 16px;">SurveyOps Gmail Integration Test</h2>
      <p style="margin: 0 0 12px; font-size: 13px; color: #334155;">
        Hello ${auth.user.fullName}, this confirms your Google Account reminder delivery configuration in SurveyOps.
      </p>
      <p style="margin: 0; font-size: 12px; color: #64748B;">
        Connected Google Email: ${auth.user.googleEmail || "Not linked"}
      </p>
    </div>
  `;

  const result = await dispatchHtmlEmail({
    to: targetEmail,
    name: auth.user.fullName,
    subject: "[SurveyOps] Test Reminder Email Delivery",
    html,
    category: "TEST_EMAIL",
    senderUserId: auth.user.id,
  });

  return NextResponse.json({
    ok: result.status === "SENT_GMAIL" || result.status === "SENT",
    status: result.status,
    recipient: targetEmail,
    error: result.error,
  });
}
