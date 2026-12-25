import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const reportId = Number(id);
  const body = await request.json();
  const title = String(body.title || "").trim();
  if (!title || Number.isNaN(reportId)) {
    return NextResponse.json({ error: "Checklist title is required." }, { status: 400 });
  }

  const count = await prisma.taskChecklistItem.count({ where: { reportId } });
  const item = await prisma.taskChecklistItem.create({
    data: {
      reportId,
      title,
      dueDate: body.dueDate ? new Date(body.dueDate) : null,
      sortOrder: count + 1,
    },
  });

  return NextResponse.json({ item }, { status: 201 });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const reportId = Number(id);
  const body = await request.json();
  const itemId = String(body.itemId || "");
  if (!itemId || Number.isNaN(reportId)) {
    return NextResponse.json({ error: "Checklist itemId is required." }, { status: 400 });
  }

  const updated = await prisma.taskChecklistItem.update({
    where: { id: itemId },
    data: {
      ...(body.completed !== undefined
        ? {
            completed: Boolean(body.completed),
            completedAt: body.completed ? new Date() : null,
          }
        : {}),
      ...(body.title !== undefined ? { title: String(body.title).trim() } : {}),
      ...(body.dueDate !== undefined
        ? { dueDate: body.dueDate ? new Date(body.dueDate) : null }
        : {}),
    },
  });

  await prisma.auditLog.create({
    data: {
      reportId,
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "CHECKLIST_UPDATE",
      summary: `${updated.completed ? "Completed" : "Reopened"} checklist "${updated.title}"`,
    },
  });

  return NextResponse.json({ item: updated });
}
