import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { dispatchHtmlEmail } from "@/lib/email";
import { formatTitleCase } from "@/lib/textFormat";

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const onlyDue = request.nextUrl.searchParams.get("due") === "true";
  const now = new Date();

  const reminders = await prisma.reminder.findMany({
    where: {
      userId: auth.user.id,
      ...(onlyDue
        ? {
            isCompleted: false,
            isDismissed: false,
            dueAt: { lte: now },
          }
        : {}),
    },
    orderBy: { dueAt: "asc" },
    include: {
      report: {
        select: {
          id: true,
          reportRefNumber: true,
          vehicleNo: true,
          insuredName: true,
          garageName: true,
        },
      },
    },
  });

  return NextResponse.json({ reminders });
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await request.json();
  const reportId = Number(body.reportId);
  const title = formatTitleCase(String(body.title || ""));
  const dueAt = body.dueAt ? new Date(body.dueAt) : new Date();
  const sendEmailReminder = Boolean(body.sendEmailReminder);

  if (Number.isNaN(reportId) || !title) {
    return NextResponse.json(
      { error: "reportId and reminder title are required." },
      { status: 400 }
    );
  }

  const targetUserId = body.userId || auth.user.id;
  const reminder = await prisma.reminder.create({
    data: {
      reportId,
      userId: targetUserId,
      title,
      dueAt,
    },
    include: {
      report: {
        select: {
          id: true,
          reportRefNumber: true,
          vehicleNo: true,
          insuredName: true,
          garageName: true,
        },
      },
      user: {
        select: { id: true, email: true, fullName: true },
      },
    },
  });

  let emailStatus: string | undefined;
  if (sendEmailReminder && reminder.user?.email) {
    const html = `
      <div style="font-family: Inter, Arial, sans-serif; color: #0F172A; max-width: 560px; margin: 0 auto; border: 1px solid #E2E8F0; border-radius: 8px; padding: 20px; background: #FFFFFF;">
        <h3 style="margin: 0 0 8px; font-size: 16px;">Survey Follow-Up Reminder</h3>
        <p style="margin: 0 0 12px; font-size: 13px; color: #334155;"><strong>${title}</strong></p>
        <p style="margin: 0; font-size: 12px; color: #64748B;">
          Report: <strong>${reminder.report.reportRefNumber}</strong> · ${reminder.report.vehicleNo} (${reminder.report.garageName})<br/>
          Due: ${dueAt.toLocaleString()}
        </p>
      </div>
    `;
    const dispatched = await dispatchHtmlEmail({
      to: reminder.user.email,
      name: reminder.user.fullName,
      subject: `[SurveyOps Reminder] ${reminder.report.reportRefNumber} · ${title}`,
      html,
      category: "REMINDER",
      senderUserId: auth.user.id,
    });
    emailStatus = dispatched.status;
    if (dispatched.status === "SENT_GMAIL" || dispatched.status === "SENT") {
      await prisma.reminder.update({
        where: { id: reminder.id },
        data: { emailSent: true },
      });
    }
  }

  await prisma.auditLog.create({
    data: {
      reportId,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "REMINDER_CREATED",
      summary: `Scheduled reminder "${title}" for ${dueAt.toLocaleString()}${
        emailStatus ? ` (Email: ${emailStatus})` : ""
      }`,
    },
  });

  return NextResponse.json({ reminder, emailStatus }, { status: 201 });
}
