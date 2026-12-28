import { NextResponse } from "next/server";
import { localClinicTimeToIso } from "@/lib/branch-time";
import { prisma } from "@/lib/prisma";
import { computeAvailableSlots } from "@/modules/booking/slots";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { slug } = await context.params;
  const url = new URL(request.url);
  const branchId = url.searchParams.get("branchId");
  const doctorId = url.searchParams.get("doctorId");
  const date = url.searchParams.get("date");

  if (!branchId || !doctorId || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "branchId, doctorId, and YYYY-MM-DD date are required." }, { status: 400 });
  }

  const branch = await prisma.branch.findFirst({
    where: { id: branchId, organization: { slug } },
    select: { id: true, timezone: true, organizationId: true },
  });
  if (!branch) return NextResponse.json({ error: "Branch not found." }, { status: 404 });

  const doctor = await prisma.doctorProfile.findFirst({
    where: { id: doctorId, branchId: branch.id, organizationId: branch.organizationId, active: true },
    select: { id: true },
  });
  if (!doctor) return NextResponse.json({ error: "Doctor not found." }, { status: 404 });

  const dayStart = new Date(localClinicTimeToIso(date, "00:00", branch.timezone));
  const dayEnd = new Date(localClinicTimeToIso(date, "23:59", branch.timezone));
  const weekday = new Date(`${date}T12:00:00.000Z`).getUTCDay();

  const [availabilities, leaves, appointments] = await Promise.all([
    prisma.availability.findMany({
      where: { doctorId: doctor.id, branchId: branch.id, weekday, active: true },
      select: { startsAt: true, endsAt: true },
      orderBy: { startsAt: "asc" },
    }),
    prisma.doctorLeave.findMany({
      where: {
        doctorId: doctor.id,
        branchId: branch.id,
        status: "APPROVED",
        startsAt: { lt: dayEnd },
        endsAt: { gt: dayStart },
      },
      select: { startsAt: true, endsAt: true },
    }),
    prisma.appointment.findMany({
      where: {
        doctorId: doctor.id,
        branchId: branch.id,
        status: { notIn: ["CANCELLED", "NO_SHOW"] },
        startsAt: { lt: dayEnd },
        endsAt: { gt: dayStart },
      },
      select: { startsAt: true, endsAt: true },
    }),
  ]);

  const slots = computeAvailableSlots({
    date,
    timezone: branch.timezone,
    windows: availabilities,
    busy: [...leaves, ...appointments],
    slotMinutes: 30,
  });

  return NextResponse.json({ date, timezone: branch.timezone, slots });
}
