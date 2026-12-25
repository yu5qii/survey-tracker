import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const body = await request.json();

  const existing = await prisma.reminder.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Reminder not found." }, { status: 404 });
  }
  if (existing.userId !== auth.user.id && auth.user.clearanceLevel < 3) {
    return NextResponse.json({ error: "403 Forbidden" }, { status: 403 });
  }

  const updated = await prisma.reminder.update({
    where: { id },
    data: {
      ...(body.isCompleted !== undefined ? { isCompleted: Boolean(body.isCompleted) } : {}),
      ...(body.isDismissed !== undefined ? { isDismissed: Boolean(body.isDismissed) } : {}),
      ...(body.dueAt !== undefined ? { dueAt: new Date(body.dueAt) } : {}),
    },
  });

  return NextResponse.json({ reminder: updated });
}
