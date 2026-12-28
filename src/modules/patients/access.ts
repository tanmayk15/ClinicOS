import { Prisma } from "@prisma/client";
import { isOrganizationWideRole } from "@/lib/rbac";
import { TenantAuthorizationError, writeAuditLog } from "@/lib/tenant-access";

export async function assertPatientClinicalBranchAccess(
  transaction: Prisma.TransactionClient,
  input: {
    organizationId: string;
    patientId: string;
    branchId: string;
    actorId: string;
    role: string;
    entityType: "consultation" | "document";
  },
) {
  const patient = await transaction.patient.findFirst({
    where: { id: input.patientId, organizationId: input.organizationId },
    include: { branchAccess: { select: { branchId: true } } },
  });
  if (!patient) return null;

  const hasDirectBranchAccess = patient.branchAccess.some(
    (entry) => entry.branchId === input.branchId,
  );
  if (!hasDirectBranchAccess && !isOrganizationWideRole(input.role)) {
    throw new TenantAuthorizationError();
  }
  if (!hasDirectBranchAccess && isOrganizationWideRole(input.role)) {
    await writeAuditLog(transaction, {
      organizationId: input.organizationId,
      actorId: input.actorId,
      action: `${input.entityType}.cross_branch_read`,
      entityType: "patient",
      entityId: input.patientId,
      metadata: { requestedBranchId: input.branchId },
    });
  }
  return patient;
}
