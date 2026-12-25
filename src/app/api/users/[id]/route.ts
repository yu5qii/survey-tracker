import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CLEARANCE_LEVELS, requireAuth, requireClearance } from "@/lib/rbac";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.SUPER_ADMIN,
    "Modifying user clearance levels"
  );
  if (denied) return denied;

  const { id } = await context.params;
  const body = await request.json();

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ...(body.clearanceLevel !== undefined
        ? { clearanceLevel: Math.min(4, Math.max(1, Number(body.clearanceLevel))) }
        : {}),
      ...(body.roleTitle !== undefined ? { roleTitle: String(body.roleTitle).trim() } : {}),
      ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
    },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      roleTitle: true,
      clearanceLevel: true,
      isActive: true,
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "USER_CLEARANCE_UPDATED",
      summary: `Updated ${updated.fullName} to Clearance Level ${updated.clearanceLevel} (${updated.roleTitle})`,
    },
  });

  return NextResponse.json({ user: updated });
}
