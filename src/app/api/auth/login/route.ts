import { NextRequest, NextResponse } from "next/server";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { classifyDatabaseError, logRouteError } from "@/lib/db-errors";

export async function POST(request: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body.", code: "INVALID_JSON" },
        { status: 400 }
      );
    }

    const payload =
      body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const email = String(payload.email || "").trim().toLowerCase();
    const password = String(payload.password || "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    await ensureDatabaseReady();

    const user = await prisma.user.findUnique({ where: { email } });
    if (
      !user ||
      !user.passwordHash ||
      !(await verifyPassword(password, user.passwordHash))
    ) {
      return NextResponse.json(
        { error: "Invalid email or password.", code: "INVALID_CREDENTIALS" },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: "User account is inactive.", code: "ACCOUNT_INACTIVE" },
        { status: 403 }
      );
    }

    const token = await signSessionToken({
      userId: user.id,
      email: user.email,
      username: user.username,
      clearanceLevel: user.clearanceLevel,
    });

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        fullName: user.fullName,
        roleTitle: user.roleTitle,
        clearanceLevel: user.clearanceLevel,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
        isProfileComplete: user.isProfileComplete,
        googleEmail: user.googleEmail,
        gmailConnected: user.gmailConnected,
        notifyOverdueEmail: user.notifyOverdueEmail,
        notifyUpcomingEmail: user.notifyUpcomingEmail,
        notifyMentionsEmail: user.notifyMentionsEmail,
        notifyInAppPopups: user.notifyInAppPopups,
      },
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());

    return response;
  } catch (err) {
    const classified = classifyDatabaseError(
      err,
      "Login failed due to a server error."
    );
    logRouteError("POST /api/auth/login", classified, err);
    return NextResponse.json(
      { error: classified.message, code: classified.code },
      { status: classified.status }
    );
  }
}
