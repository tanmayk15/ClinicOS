import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJson } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { BOOKING_COOKIE_NAME, verifyBookingSession } from "@/modules/booking/otp";
import { enqueueAppointmentCancellation } from "@/modules/notifications/queue";

const cancelSchema = z.object({ appointmentId: z.string().min(1) });

export async function GET() {
  const cookieStore = await cookies();
  const verified = verifyBookingSession(cookieStore.get(BOOKING_COOKIE_NAME)?.value);
  if (!verified) return NextResponse.json({ error: "Verification required." }, { status: 401 });

  const appointments = await prisma.appointment.findMany({
    where: {
      patient: { mobile: verified.mobile },
      startsAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    },
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      status: true,
      branch: { select: { name: true, timezone: true } },
      doctor: { select: { name: true, specialization: true } },
    },
    orderBy: { startsAt: "asc" },
    take: 50,
  });
  return NextResponse.json({ mobile: verified.mobile, appointments });
}

export async function DELETE(request: Request) {
  const cookieStore = await cookies();
  const verified = verifyBookingSession(cookieStore.get(BOOKING_COOKIE_NAME)?.value);
  if (!verified) return NextResponse.json({ error: "Verification required." }, { status: 401 });
  const parsed = await parseJson(request, cancelSchema, "Appointment identifier is required.");
  if (parsed.response) return parsed.response;

  const appointment = await prisma.appointment.findFirst({
    where: {
      id: parsed.data.appointmentId,
      patient: { mobile: verified.mobile },
      status: { in: ["BOOKED", "CONFIRMED"] },
    },
    include: {
      patient: {
        select: {
          email: true,
          mobile: true,
          allowEmailNotifications: true,
          allowSmsNotifications: true,
          allowWhatsAppNotifications: true,
        },
      },
      branch: { select: { name: true, timezone: true } },
      doctor: { select: { name: true } },
    },
  });
  if (!appointment) {
    return NextResponse.json({ error: "Upcoming appointment not found." }, { status: 404 });
  }

  await prisma.$transaction(async (transaction) => {
    await transaction.appointment.update({
      where: { id: appointment.id },
      data: {
        status: "CANCELLED",
        history: { create: { fromStatus: appointment.status, toStatus: "CANCELLED" } },
      },
    });
    await enqueueAppointmentCancellation(transaction, {
      organizationId: appointment.organizationId,
      patient: appointment.patient,
      startsAt: appointment.startsAt,
      branchName: appointment.branch.name,
      branchTimezone: appointment.branch.timezone,
      doctorName: appointment.doctor.name,
    });
  });

  return NextResponse.json({ cancelled: true });
}
