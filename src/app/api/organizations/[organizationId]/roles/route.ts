import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUserId, requireClinicAccess, TenantAuthorizationError, writeAuditLog } from "@/lib/tenant-access";
import { isBuiltinRole, PERMISSIONS } from "@/lib/rbac";
import { isSameOrigin } from "@/lib/http-security";
import { prisma } from "@/lib/prisma";

const roleInput = z.object({
  name: z.string().trim().min(2).max(60),
  permissions: z.array(z.enum(PERMISSIONS)).min(1),
});

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const userId = await getAuthenticatedUserId();
  if (!userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { organizationId } = await context.params;

  try {
    await requireClinicAccess({ userId, organizationId, permission: "role:manage" });
    const roles = await prisma.role.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ roles, permissions: PERMISSIONS });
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
    return NextResponse.json({ error: "Invalid role details." }, { status: 400 });
  }
  const parsed = roleInput.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid role details." }, { status: 400 });
  if (isBuiltinRole(parsed.data.name)) {
    return NextResponse.json(
      { error: "Custom role names cannot match a built-in role." },
      { status: 400 },
    );
  }

  try {
    await requireClinicAccess({ userId, organizationId, permission: "role:manage" });
    const role = await prisma.$transaction(async (transaction) => {
      const created = await transaction.role.create({
        data: {
          organizationId,
          name: parsed.data.name,
          permissions: [...new Set(parsed.data.permissions)],
        },
      });
      await writeAuditLog(transaction, {
        organizationId,
        actorId: userId,
        action: "role.created",
        entityType: "role",
        entityId: created.id,
        metadata: { name: created.name, permissions: created.permissions },
      });
      return created;
    });
    return NextResponse.json({ role }, { status: 201 });
  } catch (error) {
    if (error instanceof TenantAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Error && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "A role with that name already exists." }, { status: 409 });
    }
    console.error("Role creation failed.", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Unable to create the role." }, { status: 500 });
  }
}
