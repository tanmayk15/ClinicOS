import { NextResponse } from "next/server";
import { mapClinicError } from "@/lib/api-handler";
import { PlatformAuthorizationError, requirePlatformAdmin } from "@/lib/platform-auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const authResult = await requirePlatformAdmin();
    if (!authResult.user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const organizations = await prisma.organization.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        createdAt: true,
        subscription: {
          select: {
            status: true,
            billingCycle: true,
            startsAt: true,
            endsAt: true,
            graceEndsAt: true,
            plan: { select: { name: true, monthlyPrice: true, annualPrice: true } },
          },
        },
        _count: { select: { branches: true, doctors: true, staff: true, memberships: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return NextResponse.json({ organizations });
  } catch (error) {
    if (error instanceof PlatformAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return mapClinicError(error, "Unable to load organizations.", "Platform orgs GET failed.");
  }
}
