import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CLEARANCE_LEVELS, requireAuth, requireClearance } from "@/lib/rbac";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const reportId = Number(id);
  if (Number.isNaN(reportId)) {
    return NextResponse.json({ error: "Invalid report ID." }, { status: 400 });
  }

  const body = await request.json();
  const content = String(body.content || "").trim();
  const isPinnedAlert = Boolean(body.isPinnedAlert);
  if (!content) {
    return NextResponse.json({ error: "Note content cannot be empty." }, { status: 400 });
  }

  const report = await prisma.surveyReport.findUnique({ where: { id: reportId } });
  if (!report) {
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }

  // Parse @username mentions
  const mentionMatches = Array.from(content.matchAll(/@([a-zA-Z0-9._-]+)/g)).map((m) =>
    m[1].toLowerCase()
  );
  const mentionedUsers =
    mentionMatches.length > 0
      ? await prisma.user.findMany({
          where: { username: { in: mentionMatches }, isActive: true },
          select: { id: true, username: true, fullName: true },
        })
      : [];

  const note = await prisma.note.create({
    data: {
      reportId,
      authorId: auth.user.id,
      content,
      isPinnedAlert,
      mentionedUserIds: mentionedUsers.map((u) => u.id) as never,
    },
    include: {
      author: {
        select: { id: true, fullName: true, username: true, roleTitle: true, clearanceLevel: true },
      },
    },
  });

  // Notify mentioned colleagues
  for (const mentioned of mentionedUsers) {
    if (mentioned.id !== auth.user.id) {
      await prisma.notification.create({
        data: {
          userId: mentioned.id,
          reportId,
          type: "MENTION",
          title: `Mentioned by ${auth.user.fullName}`,
          message: `On ${report.reportRefNumber}: "${content.slice(0, 120)}"`,
        },
      });
    }
  }

  await prisma.auditLog.create({
    data: {
      reportId,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "NOTE_ADDED",
      summary: `${isPinnedAlert ? "Pinned alert" : "Added note"} on ${report.reportRefNumber} by ${auth.user.fullName}`,
    },
  });

  return NextResponse.json({ note }, { status: 201 });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.MANAGER,
    "Deleting notes"
  );
  if (denied) return denied;

  const { id } = await context.params;
  const reportId = Number(id);
  const noteId = request.nextUrl.searchParams.get("noteId");
  if (!noteId || Number.isNaN(reportId)) {
    return NextResponse.json({ error: "Missing noteId." }, { status: 400 });
  }

  await prisma.note.delete({ where: { id: noteId } });
  await prisma.auditLog.create({
    data: {
      reportId,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "NOTE_DELETED",
      summary: `Deleted note ${noteId} by ${auth.user.fullName}`,
    },
  });

  return NextResponse.json({ ok: true });
}
