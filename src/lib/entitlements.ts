import { prisma } from "./prisma";
import { Prisma } from "@prisma/client";

export type EntitledResource = "branches" | "doctors" | "staff";
export type SubscriptionAccessState = "ACTIVE" | "GRACE" | "READ_ONLY";

export class EntitlementLimitError extends Error {
  readonly status = 403;

  constructor(resource: EntitledResource, message?: string) {
    super(message ?? `The organization's plan limit for ${resource} has been reached.`);
    this.name = "EntitlementLimitError";
  }
}

export function evaluateSubscriptionAccess(
  subscription: {
    status: string;
    endsAt: Date | null;
    graceEndsAt: Date | null;
  } | null,
  now = new Date(),
): SubscriptionAccessState {
  if (!subscription) return "READ_ONLY";
  if (["CANCELLED", "SUSPENDED", "EXPIRED"].includes(subscription.status)) {
    return "READ_ONLY";
  }
  if (subscription.endsAt && now > subscription.endsAt) {
    if (subscription.graceEndsAt && now <= subscription.graceEndsAt) {
      return "GRACE";
    }
    return "READ_ONLY";
  }
  return "ACTIVE";
}

export async function assertCanCreate(organizationId: string, resource: EntitledResource) {
  return assertCanCreateWithClient(prisma, organizationId, resource);
}

type EntitlementClient = Pick<
  Prisma.TransactionClient,
  "organizationSubscription" | "branch" | "doctorProfile" | "staffProfile"
>;

export async function assertCanCreateWithClient(
  client: EntitlementClient,
  organizationId: string,
  resource: EntitledResource,
) {
  const subscription = await client.organizationSubscription.findUnique({
    where: { organizationId },
    include: { plan: { select: { maxBranches: true, maxDoctors: true, maxStaff: true } } },
  });
  const accessState = evaluateSubscriptionAccess(subscription);
  if (!subscription || accessState === "READ_ONLY") {
    throw new EntitlementLimitError(
      resource,
      "Your ClinicOS subscription is inactive or expired. Workspace is in read-only mode.",
    );
  }

  const currentCount =
    resource === "branches"
      ? await client.branch.count({ where: { organizationId } })
      : resource === "doctors"
        ? await client.doctorProfile.count({ where: { organizationId, active: true } })
        : await client.staffProfile.count({ where: { organizationId, employmentStatus: "ACTIVE" } });
  const maximum =
    resource === "branches"
      ? subscription.plan.maxBranches
      : resource === "doctors"
        ? subscription.plan.maxDoctors
        : subscription.plan.maxStaff;

  if (currentCount >= maximum) throw new EntitlementLimitError(resource);
}
