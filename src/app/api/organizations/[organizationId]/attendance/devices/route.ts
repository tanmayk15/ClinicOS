import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSameOrigin, mapClinicError, parseJson, requireUserId } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { requireClinicAccess, writeAuditLog } from "@/lib/tenant-access";
import { generateSecretToken, hashSecret } from "@/modules/attendance/devices";

const createDeviceSchema = z.object({
  branchId: z.string().min(1),
  provider: z.string().trim().min(2).max(50),
  name: z.string().trim().min(2).max(100),
});

const patchDeviceSchema = z.object({
  deviceId: z.string().min(1),
  active: z.boolean().optional(),
  rotateSecret: z.boolean().optional(),
});

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { userId, response } = await requireUserId();
  if (response) return response;
  const { organizationId } = await context.params;
  const branchId = new URL(request.url).searchParams.get("branchId") ?? undefined;
  try {
    await requireClinicAccess({ userId, organizationId, permission: "attendance:read", branchId });
    const devices = await prisma.attendanceDevice.findMany({
      where: { organizationId, ...(branchId ? { branchId } : {}) },
      select: {
        id: true,
        branchId: true,
        provider: true,
        name: true,
        active: true,
        lastEventAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ devices });
  } catch (error) {
    return mapClinicError(error, "Unable to load attendance devices.", "Device list failed.");
  }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = checkSameOrigin(request);
  if (originError) return originError;
  const { userId, response } = await requireUserId();
  if (response) return response;
  const { organizationId } = await context.params;
  const parsed = await parseJson(request, createDeviceSchema, "Invalid device details.");
  if (parsed.response) return parsed.response;

  try {
    await requireClinicAccess({
      userId,
      organizationId,
      permission: "attendance:correct",
      branchId: parsed.data.branchId,
    });
    const secret = generateSecretToken(32);
    const device = await prisma.$transaction(async (transaction) => {
      const created = await transaction.attendanceDevice.create({
        data: {
          organizationId,
          branchId: parsed.data.branchId,
          provider: parsed.data.provider.toUpperCase(),
          name: parsed.data.name,
          secretHash: hashSecret(secret),
        },
        select: {
          id: true,
          branchId: true,
          provider: true,
          name: true,
          active: true,
          createdAt: true,
        },
      });
      await writeAuditLog(transaction, {
        organizationId,
        actorId: userId,
        action: "attendance_device.created",
        entityType: "attendance_device",
        entityId: created.id,
        metadata: { branchId: created.branchId, provider: created.provider },
      });
      return created;
    });
    return NextResponse.json({ device, secret }, { status: 201 });
  } catch (error) {
    return mapClinicError(error, "Unable to register device.", "Device creation failed.");
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const originError = checkSameOrigin(request);
  if (originError) return originError;
  const { userId, response } = await requireUserId();
  if (response) return response;
  const { organizationId } = await context.params;
  const parsed = await parseJson(request, patchDeviceSchema, "Invalid device update.");
  if (parsed.response) return parsed.response;

  try {
    const existing = await prisma.attendanceDevice.findFirst({
      where: { id: parsed.data.deviceId, organizationId },
      select: { id: true, branchId: true },
    });
    if (!existing) return NextResponse.json({ error: "Device not found." }, { status: 404 });
    await requireClinicAccess({
      userId,
      organizationId,
      permission: "attendance:correct",
      branchId: existing.branchId,
    });
    const rotatedSecret = parsed.data.rotateSecret ? generateSecretToken(32) : null;
    const device = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.attendanceDevice.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.active !== undefined ? { active: parsed.data.active } : {}),
          ...(rotatedSecret ? { secretHash: hashSecret(rotatedSecret) } : {}),
        },
        select: {
          id: true,
          branchId: true,
          provider: true,
          name: true,
          active: true,
          lastEventAt: true,
        },
      });
      await writeAuditLog(transaction, {
        organizationId,
        actorId: userId,
        action: rotatedSecret ? "attendance_device.secret_rotated" : "attendance_device.updated",
        entityType: "attendance_device",
        entityId: updated.id,
      });
      return updated;
    });
    return NextResponse.json({ device, ...(rotatedSecret ? { secret: rotatedSecret } : {}) });
  } catch (error) {
    return mapClinicError(error, "Unable to update device.", "Device update failed.");
  }
}
