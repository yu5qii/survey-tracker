import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CLEARANCE_LEVELS, requireAuth, requireClearance } from "@/lib/rbac";
import { formatTitleCase } from "@/lib/textFormat";
import type { CustomFieldType } from "@/generated/prisma";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const fields = await prisma.customFieldDefinition.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  return NextResponse.json({ fields });
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.MANAGER,
    "Creating custom fields"
  );
  if (denied) return denied;

  const body = await request.json();
  const label = formatTitleCase(String(body.label || ""));
  const rawKey = String(body.key || label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

  if (!label || !rawKey) {
    return NextResponse.json({ error: "Field label is required." }, { status: 400 });
  }

  const count = await prisma.customFieldDefinition.count();
  const field = await prisma.customFieldDefinition.create({
    data: {
      key: rawKey,
      label,
      fieldType: (body.fieldType || "TEXT") as CustomFieldType,
      options: (Array.isArray(body.options) ? body.options : []) as never,
      isRequired: Boolean(body.isRequired),
      showInGrid: body.showInGrid !== undefined ? Boolean(body.showInGrid) : true,
      sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : count + 1,
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: auth.user.id,
      actorName: auth.user.fullName,
      action: "CUSTOM_FIELD_CREATED",
      summary: `Created custom field "${field.label}" (${field.fieldType})`,
    },
  });

  return NextResponse.json({ field }, { status: 201 });
}
