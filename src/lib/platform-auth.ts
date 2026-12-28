import { prisma } from "@/lib/prisma";
import { getAuthenticatedUserId } from "@/lib/tenant-access";

export class PlatformAuthorizationError extends Error {
  readonly status = 403;

  constructor() {
    super("Platform administrator access is required.");
    this.name = "PlatformAuthorizationError";
  }
}

export async function requirePlatformAdmin() {
  const userId = await getAuthenticatedUserId();
  if (!userId) return { user: null, status: 401 as const };
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, platformRole: true },
  });
  if (!user || user.platformRole !== "SUPER_ADMIN") {
    throw new PlatformAuthorizationError();
  }
  return { user, status: 200 as const };
}
