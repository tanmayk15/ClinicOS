import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUserId, requireClinicAccess, TenantAuthorizationError, writeAuditLog } from "@/lib/tenant-access";
import { isSameOrigin } from "@/lib/http-security";
import { prisma } from "@/lib/prisma";
import { enqueueAppointmentNotices } from "@/modules/notifications/queue";

const appointmentInput = z.object({
  branchId: z.string().min(1),
  patientId: z.string().min(1),
  doctorId: z.string().min(1),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  reason: z.string().trim().max(500).optional(),
  source: z.enum(["INTERNAL", "WALK_IN"]).default("INTERNAL"),
});

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function branchLocalTime(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    weekday: weekdays.indexOf(values.weekday),
    time: `${values.hour}:${values.minute}`,
  };
}

class ScheduleConflictError extends Error {
  constructor() {
    super("The selected doctor is not available for this time.");
    this.name = "ScheduleConflictError";
  }
}

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const userId = await getAuthenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { organizationId } = await context.params;
  const url = new URL(request.url);
  const branchId = url.searchParams.get("branchId") ?? undefined;

  try {
    const access = await requireClinicAccess({
      userId,
      organizationId,
      permission: "appointment:read",
      branchId,
    });
    const appointments = await prisma.appointment.findMany({
      where: {
        organizationId,
        ...(branchId ? { branchId } : {}),
        ...(!(access.role === "OWNER" || access.role === "ORG_ADMIN")
          ? { branchId: { in: access.assignedBranchIds } }
          : {}),
        ...(access.role === "DOCTOR" ? { doctor: { userId } } : {}),
        startsAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
      include: {
        patient: { select: { id: true, patientNumber: true, fullName: true } },
        doctor: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
      orderBy: { startsAt: "asc" },
      take: 100,
    });
    return NextResponse.json({ appointments });
  } catch (error) {
    if (error instanceof TenantAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

export async function POST(request: Request, context: RouteContext) {
  if (!isSameOrigin(request.headers.get("origin"), process.env.BETTER_AUTH_URL)) {
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  }
  const userId = await getAuthenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { organizationId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid appointment details." }, { status: 400 });
  }
  const parsed = appointmentInput.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid appointment details." }, { status: 400 });
  const input = parsed.data;
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (
    startsAt >= endsAt ||
    endsAt.getTime() - startsAt.getTime() > 12 * 60 * 60 * 1000 ||
    startsAt.getTime() < Date.now() - 5 * 60 * 1000
  ) {
    return NextResponse.json({ error: "Appointment time range is invalid." }, { status: 400 });
  }

  try {
    await requireClinicAccess({
      userId,
      organizationId,
      permission: "appointment:create",
      branchId: input.branchId,
    });
    const [branch, patient, doctor] = await Promise.all([
      prisma.branch.findFirst({
        where: { id: input.branchId, organizationId },
        select: { id: true, timezone: true, name: true },
      }),
      prisma.patient.findFirst({
        where: {
          id: input.patientId,
          organizationId,
          branchAccess: { some: { branchId: input.branchId } },
        },
        select: {
          id: true,
          email: true,
          mobile: true,
          allowEmailNotifications: true,
          allowSmsNotifications: true,
          allowWhatsAppNotifications: true,
        },
      }),
      prisma.doctorProfile.findFirst({
        where: {
          id: input.doctorId,
          organizationId,
          branchId: input.branchId,
          active: true,
        },
        select: { id: true, name: true },
      }),
    ]);
    if (!branch || !patient || !doctor) {
      return NextResponse.json({ error: "Patient, doctor, or branch not found." }, { status: 404 });
    }
    const startLocal = branchLocalTime(startsAt, branch.timezone);
    const endLocal = branchLocalTime(endsAt, branch.timezone);
    const appointment = await prisma.$transaction(
      async (transaction) => {
        const availability = await transaction.availability.findMany({
          where: {
            doctorId: doctor.id,
            branchId: branch.id,
            weekday: startLocal.weekday,
            active: true,
          },
        });
        if (
          startLocal.weekday !== endLocal.weekday ||
          !availability.some(
            (window) => window.startsAt <= startLocal.time && window.endsAt >= endLocal.time,
          )
        ) {
          throw new ScheduleConflictError();
        }
        const leave = await transaction.doctorLeave.findFirst({
          where: {
            doctorId: doctor.id,
            branchId: branch.id,
            status: "APPROVED",
            startsAt: { lt: endsAt },
            endsAt: { gt: startsAt },
          },
          select: { id: true },
        });
        if (leave) throw new ScheduleConflictError();
        const conflict = await transaction.appointment.findFirst({
          where: {
            organizationId,
            doctorId: doctor.id,
            branchId: branch.id,
            status: { notIn: ["CANCELLED", "NO_SHOW"] },
            startsAt: { lt: endsAt },
            endsAt: { gt: startsAt },
          },
          select: { id: true },
        });
        if (conflict) throw new ScheduleConflictError();

        const created = await transaction.appointment.create({
          data: {
            organizationId,
            branchId: branch.id,
            patientId: patient.id,
            doctorId: doctor.id,
            createdById: userId,
            startsAt,
            endsAt,
            reason: input.reason || null,
            source: input.source,
            history: { create: { actorId: userId, toStatus: "BOOKED" } },
          },
          include: {
            patient: { select: { id: true, patientNumber: true, fullName: true } },
            doctor: { select: { id: true, name: true } },
          },
        });
        await writeAuditLog(transaction, {
          organizationId,
          actorId: userId,
          action: "appointment.created",
          entityType: "appointment",
          entityId: created.id,
          metadata: { branchId: branch.id, source: input.source },
        });
        await enqueueAppointmentNotices(transaction, {
          organizationId,
          patient,
          startsAt,
          branchName: branch.name,
          branchTimezone: branch.timezone,
          doctorName: doctor.name,
        });
        return created;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    return NextResponse.json({ appointment }, { status: 201 });
  } catch (error) {
    if (error instanceof TenantAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof ScheduleConflictError || (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034")) {
      return NextResponse.json({ error: "The doctor already has an overlapping appointment." }, { status: 409 });
    }
    console.error("Appointment creation failed.", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Unable to create the appointment." }, { status: 500 });
  }
}
