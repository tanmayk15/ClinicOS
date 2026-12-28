import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUserId, requireClinicAccess, TenantAuthorizationError, writeAuditLog } from "@/lib/tenant-access";
import { isSameOrigin } from "@/lib/http-security";
import { prisma } from "@/lib/prisma";
import { enqueueLeaveUpdate } from "@/modules/notifications/queue";

const reviewInput = z.object({ status: z.enum(["APPROVED", "REJECTED"]) });
type RouteContext = { params: Promise<{ organizationId: string; requestId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  if (!isSameOrigin(request.headers.get("origin"), process.env.BETTER_AUTH_URL)) {
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  }
  const userId = await getAuthenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { organizationId, requestId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid leave decision." }, { status: 400 });
  }
  const parsed = reviewInput.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid leave decision." }, { status: 400 });

  try {
    const leave = await prisma.leaveRequest.findFirst({
      where: { id: requestId, organizationId },
      include: {
        staff: { select: { userId: true, email: true, branchId: true } },
        branch: { select: { timezone: true } },
      },
    });
    if (!leave) return NextResponse.json({ error: "Leave request not found." }, { status: 404 });
    await requireClinicAccess({
      userId,
      organizationId,
      permission: "leave:review",
      branchId: leave.branchId,
    });
    if (leave.status !== "PENDING") {
      return NextResponse.json({ error: "This leave request has already been reviewed." }, { status: 409 });
    }

    const doctor =
      parsed.data.status === "APPROVED" && leave.staff.userId
        ? await prisma.doctorProfile.findFirst({
            where: {
              userId: leave.staff.userId,
              organizationId,
              branchId: leave.branchId,
              active: true,
            },
            select: { id: true },
          })
        : null;
    const updated = await prisma.$transaction(
      async (transaction) => {
        if (doctor && parsed.data.status === "APPROVED") {
          const conflictingAppointments = await transaction.appointment.count({
            where: {
              doctorId: doctor.id,
              organizationId,
              branchId: leave.branchId,
              status: { notIn: ["CANCELLED", "NO_SHOW"] },
              startsAt: { lt: leave.endsAt },
              endsAt: { gt: leave.startsAt },
            },
          });
          if (conflictingAppointments > 0) {
            throw new Error("Reschedule the doctor's existing appointments before approving this leave.");
          }
        }
        const changed = await transaction.leaveRequest.updateMany({
          where: { id: leave.id, status: "PENDING" },
          data: {
            status: parsed.data.status,
            reviewedById: userId,
            reviewedAt: new Date(),
          },
        });
        if (changed.count !== 1) {
          throw new Error("Leave request was concurrently reviewed.");
        }
        if (doctor && parsed.data.status === "APPROVED") {
          await transaction.doctorLeave.create({
            data: {
              doctorId: doctor.id,
              branchId: leave.branchId,
              startsAt: leave.startsAt,
              endsAt: leave.endsAt,
              status: "APPROVED",
            },
          });
        }
        await writeAuditLog(transaction, {
          organizationId,
          actorId: userId,
          action: `leave.${parsed.data.status.toLowerCase()}`,
          entityType: "leave",
          entityId: leave.id,
          metadata: { staffId: leave.staffId, branchId: leave.branchId },
        });
        if (leave.staff.email) {
          await enqueueLeaveUpdate(transaction, {
            organizationId,
            recipient: leave.staff.email,
            status: parsed.data.status,
            startsAt: leave.startsAt,
            endsAt: leave.endsAt,
            branchTimezone: leave.branch.timezone,
          });
        }
        return transaction.leaveRequest.findUniqueOrThrow({ where: { id: leave.id } });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    return NextResponse.json({ request: updated });
  } catch (error) {
    if (error instanceof TenantAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (
      error instanceof Error &&
      (error.message === "Leave request was concurrently reviewed." ||
        error.message === "Reschedule the doctor's existing appointments before approving this leave.")
    ) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "Please reload and review the leave request again." }, { status: 409 });
    }
    console.error("Leave review failed.", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Unable to review the leave request." }, { status: 500 });
  }
}
