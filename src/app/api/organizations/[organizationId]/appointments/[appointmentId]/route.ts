import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOrigin } from "@/lib/http-security";
import { getAuthenticatedUserId, requireClinicAccess, TenantAuthorizationError, writeAuditLog } from "@/lib/tenant-access";
import { prisma } from "@/lib/prisma";
import { enqueueAppointmentCancellation } from "@/modules/notifications/queue";

const statusInput = z.object({
  status: z.enum(["CONFIRMED", "CHECKED_IN", "IN_CONSULTATION", "COMPLETED", "CANCELLED", "NO_SHOW"]),
});

const allowedTransitions: Record<string, string[]> = {
  BOOKED: ["CONFIRMED", "CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CONFIRMED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CHECKED_IN: ["IN_CONSULTATION", "CANCELLED"],
  IN_CONSULTATION: ["COMPLETED"],
};

class AppointmentStateConflictError extends Error {
  constructor() {
    super("The appointment status changed. Refresh and try again.");
    this.name = "AppointmentStateConflictError";
  }
}

type RouteContext = { params: Promise<{ organizationId: string; appointmentId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  if (!isSameOrigin(request.headers.get("origin"), process.env.BETTER_AUTH_URL)) {
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  }
  const userId = await getAuthenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { organizationId, appointmentId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid appointment status." }, { status: 400 });
  }
  const parsed = statusInput.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid appointment status." }, { status: 400 });

  try {
    const appointment = await prisma.appointment.findFirst({
      where: { id: appointmentId, organizationId },
      select: {
        id: true,
        branchId: true,
        status: true,
        startsAt: true,
        patient: {
          select: {
            email: true,
            mobile: true,
            allowEmailNotifications: true,
            allowSmsNotifications: true,
            allowWhatsAppNotifications: true,
          },
        },
        doctor: { select: { name: true } },
        branch: { select: { name: true, timezone: true } },
      },
    });
    if (!appointment) return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
    await requireClinicAccess({
      userId,
      organizationId,
      permission: "appointment:update",
      branchId: appointment.branchId,
    });
    if (!allowedTransitions[appointment.status]?.includes(parsed.data.status)) {
      return NextResponse.json(
        { error: `Cannot move an appointment from ${appointment.status} to ${parsed.data.status}.` },
        { status: 409 },
      );
    }
    const updated = await prisma.$transaction(async (transaction) => {
      const changed = await transaction.appointment.updateMany({
        where: { id: appointment.id, status: appointment.status },
        data: { status: parsed.data.status },
      });
      if (changed.count !== 1) throw new AppointmentStateConflictError();
      await transaction.appointmentStatusHistory.create({
        data: {
          appointmentId: appointment.id,
          actorId: userId,
          fromStatus: appointment.status,
          toStatus: parsed.data.status,
        },
      });
      await writeAuditLog(transaction, {
        organizationId,
        actorId: userId,
        action: "appointment.status_changed",
        entityType: "appointment",
        entityId: appointment.id,
        metadata: { from: appointment.status, to: parsed.data.status },
      });
      if (parsed.data.status === "CANCELLED") {
        await enqueueAppointmentCancellation(transaction, {
          organizationId,
          patient: appointment.patient,
          startsAt: appointment.startsAt,
          branchName: appointment.branch.name,
          branchTimezone: appointment.branch.timezone,
          doctorName: appointment.doctor.name,
        });
      }
      return transaction.appointment.findUniqueOrThrow({ where: { id: appointment.id } });
    });
    return NextResponse.json({ appointment: updated });
  } catch (error) {
    if (error instanceof AppointmentStateConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof TenantAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Appointment status update failed.", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Unable to update appointment status." }, { status: 500 });
  }
}
