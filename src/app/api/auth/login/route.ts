import { NextRequest, NextResponse } from "next/server";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  await ensureDatabaseReady();

  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: "User account is inactive." },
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

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}
