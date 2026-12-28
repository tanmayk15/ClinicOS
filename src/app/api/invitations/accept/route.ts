import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSameOrigin, mapClinicError, parseJson, requireUserId } from "@/lib/api-handler";
import { assertCanCreateWithClient } from "@/lib/entitlements";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/tenant-access";
import { hashSecret } from "@/modules/attendance/devices";

const acceptSchema = z.object({
  token: z.string().trim().min(16).max(200),
});

export async function POST(request: Request) {
  const originError = checkSameOrigin(request);
  if (originError) return originError;
  const { userId, response } = await requireUserId();
  if (response) return response;
  const parsed = await parseJson(request, acceptSchema, "Invalid invitation token.");
  if (parsed.response) return parsed.response;

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, emailVerified: true },
    });
    if (!user || !user.emailVerified) {
      return NextResponse.json({ error: "Verify your email before accepting an invitation." }, { status: 403 });
    }
    const tokenHash = hashSecret(parsed.data.token);
    const result = await prisma.$transaction(
      async (transaction) => {
        const invitation = await transaction.staffInvitation.findUnique({
          where: { tokenHash },
        });
        if (!invitation) {
          return { error: "Invitation not found.", status: 404 as const };
        }
        if (invitation.acceptedAt) {
          return { error: "Invitation has already been accepted.", status: 409 as const };
        }
        if (invitation.expiresAt < new Date()) {
          return { error: "Invitation has expired.", status: 410 as const };
        }
        if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
          return { error: "This invitation is assigned to a different email address.", status: 403 as const };
        }
        const resource = invitation.role === "DOCTOR" ? "doctors" : "staff";
        await assertCanCreateWithClient(transaction, invitation.organizationId, resource);

        const membership = await transaction.membership.upsert({
          where: { userId_organizationId: { userId: user.id, organizationId: invitation.organizationId } },
          update: { role: invitation.role, roleId: invitation.roleId },
          create: {
            userId: user.id,
            organizationId: invitation.organizationId,
            role: invitation.role,
            roleId: invitation.roleId,
          },
        });
        await transaction.branchAccess.upsert({
          where: { membershipId_branchId: { membershipId: membership.id, branchId: invitation.branchId } },
          update: {},
          create: { membershipId: membership.id, branchId: invitation.branchId },
        });
        if (invitation.role === "DOCTOR") {
          await transaction.doctorProfile.upsert({
            where: { organizationId_userId: { organizationId: invitation.organizationId, userId: user.id } },
            update: { active: true },
            create: {
              organizationId: invitation.organizationId,
              branchId: invitation.branchId,
              userId: user.id,
              name: user.name,
              email: user.email,
            },
          });
        } else {
          await transaction.staffProfile.upsert({
            where: { organizationId_userId: { organizationId: invitation.organizationId, userId: user.id } },
            update: { employmentStatus: "ACTIVE" },
            create: {
              organizationId: invitation.organizationId,
              branchId: invitation.branchId,
              userId: user.id,
              name: user.name,
              email: user.email,
              roleName: invitation.role,
            },
          });
        }
        await transaction.staffInvitation.update({
          where: { id: invitation.id },
          data: { acceptedAt: new Date() },
        });
        await writeAuditLog(transaction, {
          organizationId: invitation.organizationId,
          actorId: user.id,
          action: "staff_invitation.accepted",
          entityType: "staff_invitation",
          entityId: invitation.id,
        });
        return { organizationId: invitation.organizationId, role: invitation.role, status: 200 as const };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ organizationId: result.organizationId, role: result.role });
  } catch (error) {
    return mapClinicError(error, "Unable to accept invitation.", "Invitation acceptance failed.");
  }
}
