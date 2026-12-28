import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJson } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { verifySecret } from "@/modules/attendance/devices";
import {
  AttendanceConflictError,
  recordAttendance,
  workDateForTimezone,
} from "@/modules/attendance/workflow";

const ingestSchema = z.object({
  eventId: z.string().trim().min(1).max(200),
  staffId: z.string().min(1),
  action: z.enum(["CHECK_IN", "CHECK_OUT"]),
  occurredAt: z.iso.datetime(),
});

type RouteContext = { params: Promise<{ deviceId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { deviceId } = await context.params;
  const device = await prisma.attendanceDevice.findUnique({
    where: { id: deviceId },
    include: { branch: { select: { timezone: true } } },
  });
  if (!device || !device.active) {
    return NextResponse.json({ error: "Device not found or inactive." }, { status: 404 });
  }
  const providedSecret = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!verifySecret(providedSecret, device.secretHash)) {
    return NextResponse.json({ error: "Invalid device credentials." }, { status: 401 });
  }
  const parsed = await parseJson(request, ingestSchema, "Invalid attendance event payload.");
  if (parsed.response) return parsed.response;

  const staff = await prisma.staffProfile.findFirst({
    where: {
      id: parsed.data.staffId,
      organizationId: device.organizationId,
      branchId: device.branchId,
      employmentStatus: "ACTIVE",
    },
    select: { id: true },
  });
  if (!staff) return NextResponse.json({ error: "Staff member not found for this branch." }, { status: 404 });

  const occurredAt = new Date(parsed.data.occurredAt);
  const workDate = workDateForTimezone(occurredAt, device.branch.timezone);

  try {
    const result = await prisma.$transaction(
      async (transaction) => {
        const outcome = await recordAttendance(transaction, {
          organizationId: device.organizationId,
          branchId: device.branchId,
          staffId: staff.id,
          workDate,
          action: parsed.data.action,
          occurredAt,
          actorId: null,
          eventId: `${device.id}:${parsed.data.eventId}`,
          source: `DEVICE:${device.provider}`,
        });
        await transaction.attendanceDevice.update({
          where: { id: device.id },
          data: { lastEventAt: new Date() },
        });
        return outcome;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    return NextResponse.json({
      record: result.record,
      duplicate: result.duplicate,
    });
  } catch (error) {
    if (error instanceof AttendanceConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "Please retry this attendance event." }, { status: 503 });
    }
    console.error("Attendance device ingest failed.", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Unable to ingest attendance event." }, { status: 500 });
  }
}
