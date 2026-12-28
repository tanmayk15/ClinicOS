import { NextResponse } from "next/server";
import { mapClinicError, requireUserId } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { isOrganizationWideRole } from "@/lib/rbac";
import { requireClinicAccess } from "@/lib/tenant-access";

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { userId, response } = await requireUserId();
  if (response) return response;
  const { organizationId } = await context.params;
  const url = new URL(request.url);
  const branchId = url.searchParams.get("branchId") ?? undefined;
  const filter = url.searchParams.get("filter") ?? "upcoming";

  try {
    const access = await requireClinicAccess({
      userId,
      organizationId,
      permission: "clinical:read",
      branchId,
    });
    const now = new Date();
    const followUps = await prisma.consultation.findMany({
      where: {
        organizationId,
        ...(branchId
          ? { branchId }
          : !isOrganizationWideRole(access.role)
            ? { branchId: { in: access.assignedBranchIds } }
            : {}),
        ...(access.role === "DOCTOR" ? { doctor: { userId } } : {}),
        followUpAt: filter === "overdue" ? { lt: now } : { gte: now },
      },
      include: {
        patient: { select: { id: true, patientNumber: true, fullName: true, mobile: true } },
        doctor: { select: { id: true, name: true } },
      },
      orderBy: { followUpAt: filter === "overdue" ? "desc" : "asc" },
      take: 100,
    });
    return NextResponse.json({ followUps });
  } catch (error) {
    return mapClinicError(error, "Unable to load follow-ups.", "Follow-up query failed.");
  }
}
