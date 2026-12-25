import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CLEARANCE_LEVELS, requireAuth, requireClearance } from "@/lib/rbac";
import type { CustomFieldType } from "@/generated/prisma";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.MANAGER,
    "Updating custom fields"
  );
  if (denied) return denied;

  const { id } = await context.params;
  const body = await request.json();

  const updated = await prisma.customFieldDefinition.update({
    where: { id },
    data: {
      ...(body.label !== undefined ? { label: String(body.label).trim() } : {}),
      ...(body.fieldType !== undefined ? { fieldType: body.fieldType as CustomFieldType } : {}),
      ...(body.options !== undefined ? { options: body.options as never } : {}),
      ...(body.isRequired !== undefined ? { isRequired: Boolean(body.isRequired) } : {}),
      ...(body.showInGrid !== undefined ? { showInGrid: Boolean(body.showInGrid) } : {}),
      ...(body.sortOrder !== undefined ? { sortOrder: Number(body.sortOrder) } : {}),
    },
  });

  return NextResponse.json({ field: updated });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  // Level 1, 2, 3 cannot delete custom fields; only Level 4 Super Admin can delete custom field definitions
  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.SUPER_ADMIN,
    "Deleting custom field definitions"
  );
  if (denied) return denied;

  const { id } = await context.params;
  const existing = await prisma.customFieldDefinition.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Custom field not found." }, { status: 404 });
  }

  await prisma.customFieldDefinition.delete({ where: { id } });
  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "CUSTOM_FIELD_DELETED",
      summary: `Deleted custom field "${existing.label}" (${existing.key})`,
    },
  });

  return NextResponse.json({ ok: true });
}
