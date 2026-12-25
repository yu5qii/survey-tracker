import { NextRequest, NextResponse } from "next/server";
import { CLEARANCE_LEVELS, requireAuth, requireClearance } from "@/lib/rbac";
import { restoreFromBackup } from "@/lib/backup";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.SUPER_ADMIN,
    "Restoring from backup snapshots"
  );
  if (denied) return denied;

  const { id } = await context.params;
  try {
    const result = await restoreFromBackup(id, auth.user.id, auth.user.fullName);
    return NextResponse.json(result);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Restore failed." },
      { status: 500 }
    );
  }
}
