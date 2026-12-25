import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const [notifications, dueReminders] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: auth.user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        report: {
          select: { id: true, reportRefNumber: true, vehicleNo: true, garageName: true },
        },
      },
    }),
    prisma.reminder.findMany({
      where: {
        userId: auth.user.id,
        isCompleted: false,
        isDismissed: false,
        dueAt: { lte: new Date() },
      },
      orderBy: { dueAt: "asc" },
      include: {
        report: {
          select: { id: true, reportRefNumber: true, vehicleNo: true, garageName: true },
        },
      },
    }),
  ]);

  return NextResponse.json({ notifications, dueReminders });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await request.json();
  if (body.markAllRead) {
    await prisma.notification.updateMany({
      where: { userId: auth.user.id, isRead: false },
      data: { isRead: true },
    });
  } else if (body.id) {
    await prisma.notification.updateMany({
      where: { id: String(body.id), userId: auth.user.id },
      data: { isRead: true },
    });
  }

  return NextResponse.json({ ok: true });
}
