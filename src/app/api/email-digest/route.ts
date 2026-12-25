import { NextResponse } from "next/server";
import { CLEARANCE_LEVELS, requireAuth, requireClearance } from "@/lib/rbac";
import { runAutomatedDigestEmails } from "@/lib/email";

export async function POST() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const denied = requireClearance(
    auth.user,
    CLEARANCE_LEVELS.MANAGER,
    "Triggering email digest notifications"
  );
  if (denied) return denied;

  const result = await runAutomatedDigestEmails();
  return NextResponse.json(result);
}
