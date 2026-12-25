import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { CLEARANCE_LEVELS, requireAuth, requireClearance } from "@/lib/rbac";
import { formatTitleCase } from "@/lib/textFormat";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const users = await prisma.user.findMany({
    orderBy: [{ clearanceLevel: "desc" }, { fullName: "asc" }],
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      roleTitle: true,
      clearanceLevel: true,
      phone: true,
      avatarUrl: true,
      isActive: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ users });
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.SUPER_ADMIN,
    "Creating user accounts"
  );
  if (denied) return denied;

  const body = await request.json();
  const email = String(body.email || "").trim().toLowerCase();
  const username = String(body.username || email.split("@")[0])
    .trim()
    .toLowerCase();
  const fullName = formatTitleCase(String(body.fullName || ""));
  const roleTitle = formatTitleCase(String(body.roleTitle || "Surveyor"));
  const clearanceLevel = Math.min(4, Math.max(1, Number(body.clearanceLevel || 1)));
  const password = body.password ? String(body.password) : "";

  if (!email || !fullName) {
    return NextResponse.json({ error: "Email and fullName are required." }, { status: 400 });
  }

  const passwordHash = password ? await hashPassword(password) : null;
  const created = await prisma.user.create({
    data: {
      email,
      username,
      fullName,
      roleTitle,
      clearanceLevel,
      phone: body.phone ? String(body.phone) : null,
      passwordHash,
    },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      roleTitle: true,
      clearanceLevel: true,
      phone: true,
      isActive: true,
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "USER_CREATED",
      summary: `Created user ${created.fullName} (Clearance Level ${created.clearanceLevel})`,
    },
  });

  return NextResponse.json({ user: created }, { status: 201 });
}
