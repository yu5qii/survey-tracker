import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { auth } from "@/auth";
import { ensureDatabaseReady, prisma } from "./prisma";

export const SESSION_COOKIE_NAME = "surveyops_session";

export function getSessionCookieOptions(maxAge = 60 * 60 * 24 * 7) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET || "survey-tracker-enterprise-secret-key-change-in-prod-2026";
  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  userId: string;
  email: string;
  username: string;
  clearanceLevel: number;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (typeof payload.userId !== "string") return null;
    return {
      userId: payload.userId,
      email: String(payload.email || ""),
      username: String(payload.username || ""),
      clearanceLevel: Number(payload.clearanceLevel || 1),
    };
  } catch {
    return null;
  }
}

const USER_PUBLIC_SELECT = {
  id: true,
  email: true,
  username: true,
  fullName: true,
  roleTitle: true,
  clearanceLevel: true,
  phone: true,
  avatarUrl: true,
  isActive: true,
  isProfileComplete: true,
  googleEmail: true,
  gmailConnected: true,
  notifyOverdueEmail: true,
  notifyUpcomingEmail: true,
  notifyMentionsEmail: true,
  notifyInAppPopups: true,
  createdAt: true,
} as const;

export async function getSessionUser() {
  await ensureDatabaseReady();

  // 1. Check custom JWT cookie session first
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const payload = await verifySessionToken(token);
    if (payload) {
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: USER_PUBLIC_SELECT,
      });
      if (user && user.isActive) return user;
    }
  }

  // 2. Check Auth.js (NextAuth) Google OAuth session
  try {
    const nextAuthSession = await auth();
    if (nextAuthSession?.user?.id) {
      const user = await prisma.user.findUnique({
        where: { id: nextAuthSession.user.id },
        select: USER_PUBLIC_SELECT,
      });
      if (user && user.isActive) return user;
    }
    if (nextAuthSession?.user?.email) {
      const user = await prisma.user.findUnique({
        where: { email: nextAuthSession.user.email.toLowerCase() },
        select: USER_PUBLIC_SELECT,
      });
      if (user && user.isActive) return user;
    }
  } catch {
    // Ignore Auth.js check error when cookie isn't present
  }

  return null;
}
