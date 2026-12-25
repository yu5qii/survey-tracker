import { addHours } from "date-fns";
import { ensureDatabaseReady, prisma } from "./prisma";
import { calculateTatDays, DEFAULT_SLA_THRESHOLDS } from "./tat";

interface DigestResult {
  sentCount: number;
  recipients: string[];
}

interface GoogleSenderUser {
  id: string;
  email: string;
  fullName: string;
  googleEmail: string | null;
  googleAccessToken: string | null;
  googleRefreshToken: string | null;
  tokenExpiry: Date | null;
  gmailConnected: boolean;
}

async function getValidGoogleAccessToken(
  user: GoogleSenderUser
): Promise<string | null> {
  const nowPlusBuffer = new Date(Date.now() + 60 * 1000);
  if (
    user.googleAccessToken &&
    (!user.tokenExpiry || user.tokenExpiry > nowPlusBuffer)
  ) {
    return user.googleAccessToken;
  }

  if (
    !user.googleRefreshToken ||
    !process.env.GOOGLE_CLIENT_ID ||
    !process.env.GOOGLE_CLIENT_SECRET
  ) {
    return user.googleAccessToken;
  }

  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        refresh_token: user.googleRefreshToken,
        grant_type: "refresh_token",
      }),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      access_token: string;
      expires_in?: number;
    };

    const nextExpiry = data.expires_in
      ? new Date(Date.now() + data.expires_in * 1000)
      : null;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        googleAccessToken: data.access_token,
        ...(nextExpiry ? { tokenExpiry: nextExpiry } : {}),
      },
    });

    return data.access_token;
  } catch {
    return null;
  }
}

function encodeMimeEmail(params: {
  from: string;
  to: string;
  subject: string;
  html: string;
}): string {
  const lines = [
    `From: ${params.from}`,
    `To: ${params.to}`,
    `Subject: ${params.subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=utf-8",
    "",
    params.html,
  ];
  const raw = lines.join("\r\n");
  return Buffer.from(raw, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function sendEmailViaGmailApi(params: {
  sender: GoogleSenderUser;
  to: string;
  subject: string;
  html: string;
}): Promise<{ ok: boolean; error?: string }> {
  const accessToken = await getValidGoogleAccessToken(params.sender);
  if (!accessToken) {
    return { ok: false, error: "Google OAuth access token missing or expired." };
  }

  const fromAddress = params.sender.googleEmail || params.sender.email;
  const raw = encodeMimeEmail({
    from: `${params.sender.fullName} <${fromAddress}>`,
    to: params.to,
    subject: params.subject,
    html: params.html,
  });

  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "Gmail API error");
    return { ok: false, error: errText };
  }
  return { ok: true };
}

export async function dispatchHtmlEmail(params: {
  to: string;
  name: string;
  subject: string;
  html: string;
  category: string;
  senderUserId?: string | null;
}): Promise<{ status: string; error?: string }> {
  let status = "SIMULATED";
  let error: string | undefined;

  // 1. Try sender's connected Google Account (or fallback to any connected user) via Gmail API
  const sender = params.senderUserId
    ? await prisma.user.findUnique({
        where: { id: params.senderUserId },
        select: {
          id: true,
          email: true,
          fullName: true,
          googleEmail: true,
          googleAccessToken: true,
          googleRefreshToken: true,
          tokenExpiry: true,
          gmailConnected: true,
        },
      })
    : await prisma.user.findFirst({
        where: { gmailConnected: true, isActive: true },
        orderBy: { clearanceLevel: "desc" },
        select: {
          id: true,
          email: true,
          fullName: true,
          googleEmail: true,
          googleAccessToken: true,
          googleRefreshToken: true,
          tokenExpiry: true,
          gmailConnected: true,
        },
      });

  if (sender && sender.gmailConnected) {
    const gmailRes = await sendEmailViaGmailApi({
      sender,
      to: params.to,
      subject: params.subject,
      html: params.html,
    });
    status = gmailRes.ok ? "SENT_GMAIL" : "FAILED";
    error = gmailRes.error;
  } else if (process.env.RESEND_API_KEY) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || "SurveyOps <noreply@surveyops.local>",
          to: [params.to],
          subject: params.subject,
          html: params.html,
        }),
      });
      status = res.ok ? "SENT" : "FAILED";
    } catch {
      status = "FAILED";
    }
  }

  await prisma.emailLog.create({
    data: {
      recipientEmail: params.to,
      recipientName: params.name,
      subject: params.subject,
      htmlBody: params.html,
      category: params.category,
      status,
    },
  });

  return { status, error };
}

export async function runAutomatedDigestEmails(): Promise<DigestResult> {
  await ensureDatabaseReady();

  const slaSetting = await prisma.systemSetting.findUnique({
    where: { key: "sla_thresholds" },
  });
  const thresholds =
    (slaSetting?.value as { amberDays: number; redDays: number } | null) ||
    DEFAULT_SLA_THRESHOLDS;

  const users = await prisma.user.findMany({ where: { isActive: true } });
  const now = new Date();
  const next24h = addHours(now, 24);

  const activeReports = await prisma.surveyReport.findMany({
    where: { deletedAt: null, statusOfReport: { not: "COMPLETED" } },
    orderBy: { dateOfAssignment: "asc" },
  });

  const recipients: string[] = [];

  for (const user of users) {
    const userReports =
      user.clearanceLevel >= 3
        ? activeReports
        : activeReports.filter((r) => r.assignedToUserId === user.id);

    const overdue = user.notifyOverdueEmail
      ? userReports.filter((r) => {
          const tat = calculateTatDays({
            dateOfAssignment: r.dateOfAssignment,
            reportSubmitDate: r.reportSubmitDate,
            tatOverride: r.tatOverride,
            referenceDate: now,
          });
          return tat > thresholds.amberDays;
        })
      : [];

    const upcoming = user.notifyUpcomingEmail
      ? userReports.filter(
          (r) => r.dateOfSurvey && r.dateOfSurvey >= now && r.dateOfSurvey <= next24h
        )
      : [];

    const unreadMentions = user.notifyMentionsEmail
      ? await prisma.notification.findMany({
          where: {
            userId: user.id,
            isRead: false,
            type: { in: ["MENTION", "TASK_ASSIGNED"] },
          },
          take: 10,
        })
      : [];

    if (overdue.length === 0 && upcoming.length === 0 && unreadMentions.length === 0) {
      continue;
    }

    const html = `
      <div style="font-family: Inter, Arial, sans-serif; color: #0F172A; max-width: 640px; margin: 0 auto; border: 1px solid #E2E8F0; border-radius: 8px; padding: 24px; background: #FFFFFF;">
        <h2 style="margin: 0 0 8px; font-size: 18px; color: #0F172A;">SurveyOps Daily Digest</h2>
        <p style="margin: 0 0 20px; font-size: 13px; color: #64748B;">Hello ${user.fullName}, here is your vehicle survey SLA &amp; task summary.</p>
        ${
          overdue.length > 0
            ? `<h3 style="font-size: 14px; color: #B91C1C; margin: 16px 0 8px;">Overdue Surveys (&gt; ${thresholds.amberDays}d TAT): ${overdue.length}</h3>
               <ul style="padding-left: 18px; font-size: 13px; color: #334155;">
                 ${overdue
                   .slice(0, 8)
                   .map(
                     (r) =>
                       `<li><strong>${r.reportRefNumber}</strong> · ${r.vehicleNo} (${r.insuredName}) — ${r.garageName}</li>`
                   )
                   .join("")}
               </ul>`
            : ""
        }
        ${
          upcoming.length > 0
            ? `<h3 style="font-size: 14px; color: #1D4ED8; margin: 16px 0 8px;">Surveys Scheduled in Next 24 Hours: ${upcoming.length}</h3>
               <ul style="padding-left: 18px; font-size: 13px; color: #334155;">
                 ${upcoming
                   .map(
                     (r) =>
                       `<li><strong>${r.reportRefNumber}</strong> · ${r.vehicleNo} at ${r.garageName}</li>`
                   )
                   .join("")}
               </ul>`
            : ""
        }
        ${
          unreadMentions.length > 0
            ? `<h3 style="font-size: 14px; color: #0F172A; margin: 16px 0 8px;">New Mentions &amp; Task Assignments: ${unreadMentions.length}</h3>
               <ul style="padding-left: 18px; font-size: 13px; color: #334155;">
                 ${unreadMentions.map((n) => `<li>${n.title}: ${n.message}</li>`).join("")}
               </ul>`
            : ""
        }
      </div>
    `;

    await dispatchHtmlEmail({
      to: user.email,
      name: user.fullName,
      subject: `[SurveyOps] ${overdue.length} Overdue · ${upcoming.length} Upcoming · ${unreadMentions.length} Alerts`,
      html,
      category: "DIGEST",
      senderUserId: user.gmailConnected ? user.id : null,
    });

    recipients.push(user.email);
  }

  return { sentCount: recipients.length, recipients };
}
