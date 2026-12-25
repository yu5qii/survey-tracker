import { NextRequest, NextResponse } from "next/server";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import { hashPassword, SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { formatTitleCase } from "@/lib/textFormat";

/**
 * Initial Super Admin Setup endpoint.
 * Only works when zero users exist in the database, claiming Level 4: Super Admin.
 */
export async function POST(request: NextRequest) {
  await ensureDatabaseReady();

  const existingCount = await prisma.user.count();
  if (existingCount > 0) {
    return NextResponse.json(
      { error: "Initial Super Admin setup is already complete. Please sign in." },
      { status: 403 }
    );
  }

  const body = await request.json();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const fullName = formatTitleCase(String(body.fullName || ""));
  const roleTitle = formatTitleCase(String(body.roleTitle || "Super Admin"));
  const phone = body.phone ? String(body.phone).trim() : null;

  if (!email || !fullName || password.length < 6) {
    return NextResponse.json(
      { error: "Full name, valid email, and password (min 6 chars) are required." },
      { status: 400 }
    );
  }

  const username = email
    .split("@")[0]
    .replace(/[^a-zA-Z0-9._-]/g, "")
    .toLowerCase();

  const passwordHash = await hashPassword(password);
  const created = await prisma.user.create({
    data: {
      email,
      username,
      passwordHash,
      fullName,
      roleTitle,
      clearanceLevel: 4,
      phone,
      isProfileComplete: true,
    },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      roleTitle: true,
      clearanceLevel: true,
      phone: true,
      avatarUrl: true,
      isProfileComplete: true,
      googleEmail: true,
      gmailConnected: true,
      notifyOverdueEmail: true,
      notifyUpcomingEmail: true,
      notifyMentionsEmail: true,
      notifyInAppPopups: true,
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: created.id,
      actorName: created.fullName,
      action: "SUPER_ADMIN_SETUP",
      summary: `Initial Level 4 Super Admin account initialized for ${created.fullName} (${created.email})`,
    },
  });

  const token = await signSessionToken({
    userId: created.id,
    email: created.email,
    username: created.username,
    clearanceLevel: created.clearanceLevel,
  });

  const response = NextResponse.json({ user: created }, { status: 201 });
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  return response;
}
