import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUserId, requireClinicAccess, TenantAuthorizationError, writeAuditLog } from "@/lib/tenant-access";
import { isSameOrigin } from "@/lib/http-security";
import { prisma } from "@/lib/prisma";
import { assertPatientClinicalBranchAccess } from "@/modules/patients/access";

const consultationInput = z.object({
  branchId: z.string().min(1),
  patientId: z.string().min(1),
  doctorId: z.string().min(1),
  appointmentId: z.string().optional(),
  templateId: z.string().optional(),
  symptoms: z.string().max(5000).optional(),
  diagnosis: z.string().max(5000).optional(),
  vitals: z.record(z.string(), z.union([z.string().max(100), z.number()])).optional(),
  notes: z.string().max(20000).optional(),
  treatmentPlan: z.string().max(10000).optional(),
  followUpAt: z.iso.datetime().optional(),
});
type RouteContext = { params: Promise<{ organizationId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const userId = await getAuthenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { organizationId } = await context.params;
  const url = new URL(request.url);
  const branchId = url.searchParams.get("branchId") ?? undefined;
  const patientId = url.searchParams.get("patientId") ?? undefined;

  try {
    const access = await requireClinicAccess({
      userId,
      organizationId,
      permission: "clinical:read",
      branchId,
    });
    if (patientId && branchId) {
      await prisma.$transaction((transaction) =>
        assertPatientClinicalBranchAccess(transaction, {
          organizationId,
          patientId,
          branchId,
          actorId: userId,
          role: access.role,
          entityType: "consultation",
        }),
      );
    }
    const consultations = await prisma.consultation.findMany({
      where: {
        organizationId,
        ...(branchId ? { branchId } : {}),
        ...(!(access.role === "OWNER" || access.role === "ORG_ADMIN")
          ? { branchId: { in: access.assignedBranchIds } }
          : {}),
        ...(patientId ? { patientId } : {}),
        ...(access.role === "DOCTOR" ? { doctor: { userId } } : {}),
      },
      include: {
        patient: { select: { id: true, patientNumber: true, fullName: true } },
        doctor: { select: { id: true, name: true } },
        prescriptions: { include: { items: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return NextResponse.json({ consultations });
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
    return NextResponse.json({ error: "Invalid consultation details." }, { status: 400 });
  }
  const parsed = consultationInput.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid consultation details." }, { status: 400 });
  const input = parsed.data;

  try {
    const access = await requireClinicAccess({
      userId,
      organizationId,
      permission: "clinical:write",
      branchId: input.branchId,
    });
    const [patient, doctor, appointment] = await Promise.all([
      prisma.patient.findFirst({
        where: {
          id: input.patientId,
          organizationId,
          branchAccess: { some: { branchId: input.branchId } },
        },
        select: { id: true },
      }),
      prisma.doctorProfile.findFirst({
        where: {
          id: input.doctorId,
          organizationId,
          branchId: input.branchId,
          active: true,
          ...(access.role === "DOCTOR" ? { userId } : {}),
        },
        select: { id: true },
      }),
      input.appointmentId
        ? prisma.appointment.findFirst({
            where: {
              id: input.appointmentId,
              organizationId,
              branchId: input.branchId,
              patientId: input.patientId,
              doctorId: input.doctorId,
              status: { in: ["CHECKED_IN", "IN_CONSULTATION"] },
            },
            select: { id: true, status: true },
          })
        : Promise.resolve(null),
    ]);
    if (!patient || !doctor || (input.appointmentId && !appointment)) {
      return NextResponse.json({ error: "Patient, doctor, or checked-in appointment not found." }, { status: 404 });
    }
    if (
      input.appointmentId &&
      (await prisma.consultation.findUnique({ where: { appointmentId: input.appointmentId }, select: { id: true } }))
    ) {
      return NextResponse.json({ error: "A consultation already exists for this appointment." }, { status: 409 });
    }

    const templateId =
      input.templateId && !input.templateId.startsWith("default-")
        ? input.templateId
        : null;
    if (templateId) {
      const template = await prisma.consultationTemplate.findFirst({
        where: { id: templateId, organizationId, active: true },
        select: { id: true },
      });
      if (!template) {
        return NextResponse.json({ error: "Consultation template not found." }, { status: 404 });
      }
    }

    const consultation = await prisma.$transaction(async (transaction) => {
      const created = await transaction.consultation.create({
        data: {
          organizationId,
          branchId: input.branchId,
          patientId: input.patientId,
          doctorId: input.doctorId,
          appointmentId: input.appointmentId ?? null,
          templateId,
          symptoms: input.symptoms || null,
          diagnosis: input.diagnosis || null,
          vitals: input.vitals,
          notes: input.notes || null,
          treatmentPlan: input.treatmentPlan || null,
          followUpAt: input.followUpAt ? new Date(input.followUpAt) : null,
        },
      });
      if (appointment?.status === "CHECKED_IN") {
        await transaction.appointment.update({
          where: { id: appointment.id },
          data: {
            status: "IN_CONSULTATION",
            history: {
              create: {
                actorId: userId,
                fromStatus: "CHECKED_IN",
                toStatus: "IN_CONSULTATION",
              },
            },
          },
        });
      }
      await writeAuditLog(transaction, {
        organizationId,
        actorId: userId,
        action: "consultation.created",
        entityType: "consultation",
        entityId: created.id,
        metadata: { branchId: input.branchId, appointmentId: input.appointmentId ?? null },
      });
      return created;
    });
    return NextResponse.json({ consultation }, { status: 201 });
  } catch (error) {
    if (error instanceof TenantAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Consultation creation failed.", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Unable to create the consultation." }, { status: 500 });
  }
}
