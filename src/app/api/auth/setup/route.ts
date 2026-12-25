import { NextRequest, NextResponse } from "next/server";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  getSessionCookieOptions,
  hashPassword,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from "@/lib/auth";
import { classifyDatabaseError, logRouteError } from "@/lib/db-errors";
import { formatTitleCase } from "@/lib/textFormat";

const SETUP_ALREADY_COMPLETE = Symbol("SETUP_ALREADY_COMPLETE");

/**
 * Initial Super Admin Setup endpoint.
 * Only works when zero users exist in the database, claiming Level 4: Super Admin.
 */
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
    const fullName = formatTitleCase(String(payload.fullName || ""));
    const roleTitle =
      formatTitleCase(String(payload.roleTitle || "Super Admin")) || "Super Admin";
    const phone = payload.phone ? String(payload.phone).trim() : null;

    const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (!emailLooksValid || !fullName || password.length < 6) {
      return NextResponse.json(
        {
          error:
            "Full name, valid email, and password (min 6 chars) are required.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    await ensureDatabaseReady();

    const rawUsername = email
      .split("@")[0]
      .replace(/[^a-zA-Z0-9._-]/g, "")
      .toLowerCase();
    const username = rawUsername || "admin";

    const passwordHash = await hashPassword(password);

    const created = await prisma.$transaction(async (tx) => {
      const existingCount = await tx.user.count();
      if (existingCount > 0) {
        return SETUP_ALREADY_COMPLETE;
      }

      const user = await tx.user.create({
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

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          actorName: user.fullName,
          action: "SUPER_ADMIN_SETUP",
          summary: `Initial Level 4 Super Admin account initialized for ${user.fullName} (${user.email})`,
        },
      });

      return user;
    });

    if (created === SETUP_ALREADY_COMPLETE) {
      return NextResponse.json(
        {
          error:
            "Initial Super Admin setup is already complete. Please sign in.",
          code: "SETUP_COMPLETE",
        },
        { status: 403 }
      );
    }

    const token = await signSessionToken({
      userId: created.id,
      email: created.email,
      username: created.username,
      clearanceLevel: created.clearanceLevel,
    });

    const response = NextResponse.json({ user: created }, { status: 201 });
    response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());

    return response;
  } catch (err) {
    const classified = classifyDatabaseError(
      err,
      "Super Admin setup failed due to a server error."
    );
    logRouteError("POST /api/auth/setup", classified, err);
    return NextResponse.json(
      { error: classified.message, code: classified.code },
      { status: classified.status }
    );
  }
}
