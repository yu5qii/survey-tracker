import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { formatTitleCase } from "@/lib/textFormat";

export async function PATCH(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await request.json();
  const {
    fullName,
    roleTitle,
    phone,
    avatarUrl,
    notifyOverdueEmail,
    notifyUpcomingEmail,
    notifyMentionsEmail,
    notifyInAppPopups,
  } = body;

  const updated = await prisma.user.update({
    where: { id: auth.user.id },
    data: {
      ...(fullName !== undefined ? { fullName: formatTitleCase(String(fullName)) } : {}),
      ...(roleTitle !== undefined ? { roleTitle: formatTitleCase(String(roleTitle)) } : {}),
      ...(phone !== undefined ? { phone: phone ? String(phone).trim() : null } : {}),
      ...(avatarUrl !== undefined ? { avatarUrl: avatarUrl ? String(avatarUrl).trim() : null } : {}),
      isProfileComplete: true,
      ...(notifyOverdueEmail !== undefined ? { notifyOverdueEmail: Boolean(notifyOverdueEmail) } : {}),
      ...(notifyUpcomingEmail !== undefined ? { notifyUpcomingEmail: Boolean(notifyUpcomingEmail) } : {}),
      ...(notifyMentionsEmail !== undefined ? { notifyMentionsEmail: Boolean(notifyMentionsEmail) } : {}),
      ...(notifyInAppPopups !== undefined ? { notifyInAppPopups: Boolean(notifyInAppPopups) } : {}),
    },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      roleTitle: true,
      clearanceLevel: true,
      phone: true,
      avatarUrl: true,
      isProfileComplete: true,
      googleEmail: true,
      gmailConnected: true,
      notifyOverdueEmail: true,
      notifyUpcomingEmail: true,
      notifyMentionsEmail: true,
      notifyInAppPopups: true,
    },
  });

  return NextResponse.json({ user: updated });
}
