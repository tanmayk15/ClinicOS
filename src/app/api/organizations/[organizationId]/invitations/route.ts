import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSameOrigin, mapClinicError, parseJson, requireUserId } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { requireClinicAccess, writeAuditLog } from "@/lib/tenant-access";
import { generateSecretToken, hashSecret } from "@/modules/attendance/devices";
import { enqueueNotification } from "@/modules/notifications/queue";

const inviteSchema = z.object({
  branchId: z.string().min(1),
  email: z.email().trim().toLowerCase().max(254),
  role: z.enum(["DOCTOR", "RECEPTIONIST", "ACCOUNTANT", "BRANCH_MANAGER", "ORG_ADMIN"]),
  roleId: z.string().optional(),
});

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { userId, response } = await requireUserId();
  if (response) return response;
  const { organizationId } = await context.params;
  try {
    await requireClinicAccess({ userId, organizationId, permission: "staff:manage" });
    const invitations = await prisma.staffInvitation.findMany({
      where: { organizationId, acceptedAt: null },
      select: {
        id: true,
        email: true,
        role: true,
        branchId: true,
        expiresAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return NextResponse.json({ invitations });
  } catch (error) {
    return mapClinicError(error, "Unable to load invitations.", "Invitation list failed.");
  }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = checkSameOrigin(request);
  if (originError) return originError;
  const { userId, response } = await requireUserId();
  if (response) return response;
  const { organizationId } = await context.params;
  const parsed = await parseJson(request, inviteSchema, "Invalid invitation details.");
  if (parsed.response) return parsed.response;

  try {
    await requireClinicAccess({
      userId,
      organizationId,
      permission: "staff:manage",
      branchId: parsed.data.branchId,
    });
    const token = generateSecretToken(32);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const invitation = await prisma.$transaction(async (transaction) => {
      const created = await transaction.staffInvitation.create({
        data: {
          organizationId,
          branchId: parsed.data.branchId,
          email: parsed.data.email,
          role: parsed.data.role,
          roleId: parsed.data.roleId ?? null,
          tokenHash: hashSecret(token),
          invitedById: userId,
          expiresAt,
        },
        select: {
          id: true,
          email: true,
          role: true,
          branchId: true,
          expiresAt: true,
          createdAt: true,
        },
      });
      await writeAuditLog(transaction, {
        organizationId,
        actorId: userId,
        action: "staff_invitation.created",
        entityType: "staff_invitation",
        entityId: created.id,
        metadata: { email: created.email, role: created.role, branchId: created.branchId },
      });
      await enqueueNotification(transaction, {
        organizationId,
        channel: "EMAIL",
        recipient: created.email,
        template: "APPOINTMENT_CONFIRMED",
        payload: { branchName: "ClinicOS", doctorName: `Invitation role: ${created.role}`, startsAt: expiresAt.toISOString() },
      });
      return created;
    });
    return NextResponse.json(
      {
        invitation,
        ...(process.env.NODE_ENV !== "production" ? { inviteToken: token } : {}),
      },
      { status: 201 },
    );
  } catch (error) {
    return mapClinicError(error, "Unable to create invitation.", "Invitation creation failed.");
  }
}
