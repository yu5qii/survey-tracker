import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CLEARANCE_LEVELS, requireAuth, requireClearance } from "@/lib/rbac";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const settings = await prisma.systemSetting.findMany();
  const map: Record<string, unknown> = {};
  for (const s of settings) {
    map[s.key] = s.value;
  }
  return NextResponse.json({ settings: map });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.SUPER_ADMIN,
    "Updating system settings"
  );
  if (denied) return denied;

  const body = await request.json();
  const entries = Object.entries(body as Record<string, unknown>);
  for (const [key, value] of entries) {
    await prisma.systemSetting.upsert({
      where: { key },
      update: { value: value as never },
      create: { key, value: value as never },
    });
  }

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "SETTINGS_UPDATED",
      summary: `Updated system settings (${entries.map(([k]) => k).join(", ")})`,
    },
  });

  return NextResponse.json({ ok: true });
}
