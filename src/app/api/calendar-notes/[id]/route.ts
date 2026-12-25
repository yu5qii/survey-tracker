import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CLEARANCE_LEVELS, requireAuth, requireClearance } from "@/lib/rbac";
import { formatTitleCase } from "@/lib/textFormat";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.calendarNote.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Calendar note not found." }, { status: 404 });
  }

  // Creators can edit their own notes; Level 3+ can edit any note
  if (
    existing.createdByUserId !== auth.user.id &&
    auth.user.clearanceLevel < CLEARANCE_LEVELS.MANAGER
  ) {
    return NextResponse.json(
      { error: "403 Forbidden: You can only edit your own calendar notes." },
      { status: 403 }
    );
  }

  const body = await request.json();
  const updated = await prisma.calendarNote.update({
    where: { id },
    data: {
      ...(body.title !== undefined ? { title: formatTitleCase(String(body.title)) } : {}),
      ...(body.content !== undefined
        ? { content: body.content ? String(body.content).trim() : null }
        : {}),
      ...(body.color !== undefined ? { color: String(body.color) } : {}),
      ...(body.date !== undefined
        ? { date: new Date(`${String(body.date).slice(0, 10)}T00:00:00.000Z`) }
        : {}),
    },
    include: {
      createdBy: {
        select: {
          id: true,
          fullName: true,
          username: true,
          clearanceLevel: true,
        },
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "CALENDAR_NOTE_UPDATED",
      summary: `Updated calendar note "${updated.title}"`,
    },
  });

  return NextResponse.json({ note: updated });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  // Enforce clearance-level deletion rule: only Level 3+ can delete notes
  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.MANAGER,
    "Deleting calendar notes"
  );
  if (denied) return denied;

  const { id } = await context.params;
  const existing = await prisma.calendarNote.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Calendar note not found." }, { status: 404 });
  }

  await prisma.calendarNote.delete({ where: { id } });

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "CALENDAR_NOTE_DELETED",
      summary: `Deleted calendar note "${existing.title}"`,
    },
  });

  return NextResponse.json({ ok: true });
}
