import { NextResponse } from "next/server";
import { mapClinicError, requireUserId } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { hasPermission, isOrganizationWideRole } from "@/lib/rbac";
import { requireClinicAccess, TenantAuthorizationError } from "@/lib/tenant-access";
import { fromMinorUnits, toMinorUnits } from "@/modules/billing/money";

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { userId, response } = await requireUserId();
  if (response) return response;
  const { organizationId } = await context.params;
  const url = new URL(request.url);
  const requestedBranchId = url.searchParams.get("branchId") ?? undefined;
  const fromParam = url.searchParams.get("from");
  const toParam = url.searchParams.get("to");

  const fromDate = fromParam ? new Date(fromParam) : undefined;
  const toDate = toParam ? new Date(toParam) : undefined;
  if (
    (fromDate && Number.isNaN(fromDate.getTime())) ||
    (toDate && Number.isNaN(toDate.getTime()))
  ) {
    return NextResponse.json({ error: "Invalid date range." }, { status: 400 });
  }

  try {
    const isAllBranches = requestedBranchId === "ALL";
    const membership = await prisma.membership.findUnique({
      where: { userId_organizationId: { userId, organizationId } },
      include: {
        customRole: { select: { permissions: true } },
        branchAccess: { select: { branchId: true } },
      },
    });
    if (!membership) throw new TenantAuthorizationError();
    if (isAllBranches && !isOrganizationWideRole(membership.role)) {
      throw new TenantAuthorizationError();
    }

    const branchId = isAllBranches ? undefined : requestedBranchId;
    const customPermissions = membership.customRole?.permissions ?? [];
    const canSeeAppointments = hasPermission(membership.role, "appointment:read", customPermissions);
    const canSeeInvoices =
      hasPermission(membership.role, "invoice:read", customPermissions) ||
      hasPermission(membership.role, "reports:read", customPermissions);
    const canSeePatients = hasPermission(membership.role, "patient:read", customPermissions);
    const canSeeAttendance = hasPermission(membership.role, "attendance:read", customPermissions);
    const canReviewLeave = hasPermission(membership.role, "leave:review", customPermissions);

    if (branchId) {
      await requireClinicAccess({
        userId,
        organizationId,
        permission: canSeeAppointments ? "appointment:read" : "invoice:read",
        branchId,
      });
    }

    const branchFilter = branchId
      ? { branchId }
      : isOrganizationWideRole(membership.role)
        ? {}
        : { branchId: { in: membership.branchAccess.map((entry) => entry.branchId) } };
    const dateFilter =
      fromDate || toDate
        ? {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lte: toDate } : {}),
          }
        : undefined;

    const [
      appointmentGroups,
      patientCount,
      doctorCount,
      invoiceAgg,
      paymentAgg,
      refundAgg,
      pendingLeaveCount,
      attendanceCount,
    ] = await Promise.all([
      canSeeAppointments
        ? prisma.appointment.groupBy({
            by: ["status"],
            where: { organizationId, ...branchFilter, ...(dateFilter ? { startsAt: dateFilter } : {}) },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      canSeePatients
        ? prisma.patient.count({
            where: {
              organizationId,
              ...(branchId ? { branchAccess: { some: { branchId } } } : {}),
            },
          })
        : Promise.resolve(0),
      canSeeAppointments
        ? prisma.doctorProfile.count({ where: { organizationId, active: true, ...branchFilter } })
        : Promise.resolve(0),
      canSeeInvoices
        ? prisma.invoice.aggregate({
            where: { organizationId, ...branchFilter, ...(dateFilter ? { createdAt: dateFilter } : {}) },
            _sum: { total: true },
            _count: { _all: true },
          })
        : Promise.resolve(null),
      canSeeInvoices
        ? prisma.payment.aggregate({
            where: {
              status: "COMPLETED",
              invoice: { organizationId, ...branchFilter },
              ...(dateFilter ? { createdAt: dateFilter } : {}),
            },
            _sum: { amount: true },
          })
        : Promise.resolve(null),
      canSeeInvoices
        ? prisma.refund.aggregate({
            where: {
              status: "REFUNDED",
              invoice: { organizationId, ...branchFilter },
              ...(dateFilter ? { createdAt: dateFilter } : {}),
            },
            _sum: { amount: true },
          })
        : Promise.resolve(null),
      canReviewLeave
        ? prisma.leaveRequest.count({
            where: { organizationId, status: "PENDING", ...branchFilter },
          })
        : Promise.resolve(0),
      canSeeAttendance
        ? prisma.attendanceRecord.count({
            where: { organizationId, ...branchFilter, checkInAt: { not: null } },
          })
        : Promise.resolve(0),
    ]);

    const appointmentsByStatus: Record<string, number> = {};
    for (const row of appointmentGroups) {
      appointmentsByStatus[row.status] = row._count._all;
    }

    const billedPaise = invoiceAgg?._sum.total ? toMinorUnits(invoiceAgg._sum.total.toNumber()) : 0;
    const collectedPaise = paymentAgg?._sum.amount
      ? toMinorUnits(paymentAgg._sum.amount.toNumber())
      : 0;
    const refundedPaise = refundAgg?._sum.amount
      ? toMinorUnits(refundAgg._sum.amount.toNumber())
      : 0;
    const outstandingPaise = Math.max(0, billedPaise - collectedPaise + refundedPaise);

    return NextResponse.json({
      scope: isAllBranches ? "ALL" : branchId ?? "ASSIGNED",
      appointments: canSeeAppointments ? appointmentsByStatus : null,
      patientsCount: canSeePatients ? patientCount : null,
      doctorsCount: canSeeAppointments ? doctorCount : null,
      billing: canSeeInvoices
        ? {
            invoiceCount: invoiceAgg?._count._all ?? 0,
            billed: fromMinorUnits(billedPaise),
            collected: fromMinorUnits(collectedPaise),
            refunded: fromMinorUnits(refundedPaise),
            outstanding: fromMinorUnits(outstandingPaise),
          }
        : null,
      staffOps:
        canSeeAttendance || canReviewLeave
          ? {
              pendingLeaveRequests: canReviewLeave ? pendingLeaveCount : null,
              attendanceRecords: canSeeAttendance ? attendanceCount : null,
            }
          : null,
    });
  } catch (error) {
    return mapClinicError(error, "Unable to load overview report.", "Overview report failed.");
  }
}
