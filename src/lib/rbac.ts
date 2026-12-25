import { NextResponse } from "next/server";
import { getSessionUser } from "./auth";

export const CLEARANCE_LEVELS = {
  DATA_ENTRY: 1,
  SURVEYOR: 2,
  MANAGER: 3,
  SUPER_ADMIN: 4,
} as const;

export const CLEARANCE_LABELS: Record<number, string> = {
  1: "Level 1 · Data Entry",
  2: "Level 2 · Surveyor",
  3: "Level 3 · Manager",
  4: "Level 4 · Super Admin",
};

export type AuthenticatedUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;

/**
 * Ensures the request has an authenticated active user session.
 */
export async function requireAuth(): Promise<
  | { user: AuthenticatedUser; error?: never }
  | { user?: never; error: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      error: NextResponse.json(
        { error: "Authentication required. Please sign in." },
        { status: 401 }
      ),
    };
  }
  return { user };
}

/**
 * Enforces a minimum clearance level on API mutations.
 * Returns 403 Forbidden if the user lacks sufficient clearance.
 */
export function requireClearance(
  user: AuthenticatedUser,
  minLevel: number,
  actionDescription: string
): NextResponse | null {
  if (user.clearanceLevel < minLevel) {
    const requiredLabel = CLEARANCE_LABELS[minLevel] || `Level ${minLevel}`;
    const userLabel = CLEARANCE_LABELS[user.clearanceLevel] || `Level ${user.clearanceLevel}`;
    return NextResponse.json(
      {
        error: `403 Forbidden: ${actionDescription} requires ${requiredLabel}. Your clearance is ${userLabel}.`,
        requiredLevel: minLevel,
        currentLevel: user.clearanceLevel,
      },
      { status: 403 }
    );
  }
  return null;
}

/**
 * Checks whether the user can edit a specific survey report.
 * Level 1 & 2 can edit records assigned to them or unassigned; Level 3 & 4 can edit any record.
 */
export function canEditReport(
  user: AuthenticatedUser,
  report: { assignedToUserId: string | null }
): boolean {
  if (user.clearanceLevel >= CLEARANCE_LEVELS.MANAGER) return true;
  if (!report.assignedToUserId) return true;
  return report.assignedToUserId === user.id;
}

export function getPermissionsForUser(user: AuthenticatedUser) {
  return {
    canCreateReport: user.clearanceLevel >= CLEARANCE_LEVELS.DATA_ENTRY,
    canSoftDeleteReport: user.clearanceLevel >= CLEARANCE_LEVELS.MANAGER,
    canHardDeleteReport: user.clearanceLevel >= CLEARANCE_LEVELS.SUPER_ADMIN,
    canRestoreReport: user.clearanceLevel >= CLEARANCE_LEVELS.SUPER_ADMIN,
    canDeleteNote: user.clearanceLevel >= CLEARANCE_LEVELS.MANAGER,
    canManageCustomFields: user.clearanceLevel >= CLEARANCE_LEVELS.MANAGER,
    canDeleteCustomFields: user.clearanceLevel >= CLEARANCE_LEVELS.SUPER_ADMIN,
    canManageUsers: user.clearanceLevel >= CLEARANCE_LEVELS.SUPER_ADMIN,
    canConfigureSettings: user.clearanceLevel >= CLEARANCE_LEVELS.SUPER_ADMIN,
    canTriggerBackup: user.clearanceLevel >= CLEARANCE_LEVELS.MANAGER,
    canRestoreBackup: user.clearanceLevel >= CLEARANCE_LEVELS.SUPER_ADMIN,
    canImportExcel: user.clearanceLevel >= CLEARANCE_LEVELS.DATA_ENTRY,
  };
}
