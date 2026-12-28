import { Prisma } from "@prisma/client";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJson } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { BOOKING_COOKIE_NAME, verifyBookingSession } from "@/modules/booking/otp";
import { enqueueAppointmentNotices } from "@/modules/notifications/queue";

const bookSchema = z.object({
  branchId: z.string().min(1),
  doctorId: z.string().min(1),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  fullName: z.string().trim().min(2).max(120),
  email: z.email().trim().toLowerCase().max(254).optional().or(z.literal("")),
  reason: z.string().trim().max(500).optional(),
  allowSmsNotifications: z.boolean().optional(),
  allowEmailNotifications: z.boolean().optional(),
});

type RouteContext = { params: Promise<{ slug: string }> };

export async function POST(request: Request, context: RouteContext) {
  const cookieStore = await cookies();
  const verified = verifyBookingSession(cookieStore.get(BOOKING_COOKIE_NAME)?.value);
  if (!verified) {
    return NextResponse.json({ error: "Verify your mobile number before booking." }, { status: 401 });
  }
  const { slug } = await context.params;
  const parsed = await parseJson(request, bookSchema, "Invalid booking details.");
  if (parsed.response) return parsed.response;
  const input = parsed.data;
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (endsAt <= startsAt || startsAt <= new Date()) {
    return NextResponse.json({ error: "Choose a valid future appointment slot." }, { status: 400 });
  }

  try {
    const branch = await prisma.branch.findFirst({
      where: { id: input.branchId, organization: { slug } },
      select: { id: true, name: true, timezone: true, organizationId: true },
    });
    if (!branch) return NextResponse.json({ error: "Clinic branch not found." }, { status: 404 });

    const doctor = await prisma.doctorProfile.findFirst({
      where: { id: input.doctorId, branchId: branch.id, organizationId: branch.organizationId, active: true },
      select: { id: true, name: true },
    });
    if (!doctor) return NextResponse.json({ error: "Doctor not found." }, { status: 404 });

    const appointment = await prisma.$transaction(
      async (transaction) => {
        const [leave, conflict] = await Promise.all([
          transaction.doctorLeave.findFirst({
            where: {
              doctorId: doctor.id,
              branchId: branch.id,
              status: "APPROVED",
              startsAt: { lt: endsAt },
              endsAt: { gt: startsAt },
            },
            select: { id: true },
          }),
          transaction.appointment.findFirst({
            where: {
              organizationId: branch.organizationId,
              doctorId: doctor.id,
              branchId: branch.id,
              status: { notIn: ["CANCELLED", "NO_SHOW"] },
              startsAt: { lt: endsAt },
              endsAt: { gt: startsAt },
            },
            select: { id: true },
          }),
        ]);
        if (leave || conflict) {
          throw new Error("SLOT_UNAVAILABLE");
        }

        let patient = await transaction.patient.findFirst({
          where: {
            organizationId: branch.organizationId,
            mobile: verified.mobile,
            fullName: { equals: input.fullName, mode: "insensitive" },
          },
        });
        if (!patient) {
          const org = await transaction.organization.update({
            where: { id: branch.organizationId },
            data: { patientSequence: { increment: 1 } },
            select: { patientSequence: true },
          });
          patient = await transaction.patient.create({
            data: {
              organizationId: branch.organizationId,
              patientNumber: `PT-${String(org.patientSequence).padStart(5, "0")}`,
              fullName: input.fullName,
              mobile: verified.mobile,
              mobileVerified: true,
              email: input.email || null,
              allowSmsNotifications: Boolean(input.allowSmsNotifications),
              allowEmailNotifications: Boolean(input.allowEmailNotifications),
              notificationConsentAt:
                input.allowSmsNotifications || input.allowEmailNotifications ? new Date() : null,
              branchAccess: { create: { branchId: branch.id } },
            },
          });
        } else {
          await transaction.patientBranchAccess.upsert({
            where: { patientId_branchId: { patientId: patient.id, branchId: branch.id } },
            update: {},
            create: { patientId: patient.id, branchId: branch.id },
          });
        }

        const created = await transaction.appointment.create({
          data: {
            organizationId: branch.organizationId,
            branchId: branch.id,
            patientId: patient.id,
            doctorId: doctor.id,
            startsAt,
            endsAt,
            reason: input.reason || null,
            source: "ONLINE",
            history: { create: { toStatus: "BOOKED" } },
          },
          select: {
            id: true,
            startsAt: true,
            endsAt: true,
            status: true,
            doctor: { select: { name: true } },
            branch: { select: { name: true, timezone: true } },
          },
        });
        await enqueueAppointmentNotices(transaction, {
          organizationId: branch.organizationId,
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
    if (
      (error instanceof Error && error.message === "SLOT_UNAVAILABLE") ||
      (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034")
    ) {
      return NextResponse.json({ error: "That time slot is no longer available." }, { status: 409 });
    }
    console.error("Public booking failed.", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Unable to complete booking." }, { status: 500 });
  }
}
