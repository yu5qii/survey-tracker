import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/rbac";
import { formatTitleCase } from "@/lib/textFormat";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const notes = await prisma.calendarNote.findMany({
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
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

  return NextResponse.json({ notes });
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await request.json();
  const title = formatTitleCase(String(body.title || ""));
  const content = body.content ? String(body.content).trim() : null;
  const color = String(body.color || "blue");
  const dateStr = String(body.date || "");

  if (!title || !dateStr) {
    return NextResponse.json(
      { error: "Note date and title are required." },
      { status: 400 }
    );
  }

  const parsedDate = new Date(`${dateStr.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime())) {
    return NextResponse.json({ error: "Invalid date format." }, { status: 400 });
  }

  const note = await prisma.calendarNote.create({
    data: {
      date: parsedDate,
      title,
      content,
      color,
      createdByUserId: auth.user.id,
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
      action: "CALENDAR_NOTE_CREATED",
      summary: `Added calendar note "${title}" on ${dateStr.slice(0, 10)}`,
    },
  });

  return NextResponse.json({ note }, { status: 201 });
}
