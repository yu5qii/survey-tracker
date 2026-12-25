import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getPermissionsForUser } from "@/lib/rbac";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import { seedDatabase } from "@/lib/seed";
import { ensureBackgroundSchedulerStarted } from "@/lib/scheduler";

export async function GET() {
  await ensureDatabaseReady();
  await seedDatabase();
  ensureBackgroundSchedulerStarted();

  const [user, userCount] = await Promise.all([
    getSessionUser(),
    prisma.user.count(),
  ]);

  const googleOAuthConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );

  if (!user) {
    return NextResponse.json({
      authenticated: false,
      needsSetup: userCount === 0,
      googleOAuthConfigured,
      user: null,
      permissions: null,
    });
  }

  return NextResponse.json({
    authenticated: true,
    needsSetup: false,
    googleOAuthConfigured,
    user,
    permissions: getPermissionsForUser(user),
  });
}
