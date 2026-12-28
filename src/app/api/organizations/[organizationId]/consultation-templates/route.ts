import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSameOrigin, mapClinicError, parseJson, requireUserId } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { requireClinicAccess, writeAuditLog } from "@/lib/tenant-access";
import { DEFAULT_CONSULTATION_TEMPLATES } from "@/modules/consultations/templates";

const templateSchema = z.object({
  specialty: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(100),
  fields: z
    .array(
      z.object({
        key: z.string().trim().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/),
        label: z.string().trim().min(1).max(80),
        type: z.enum(["text", "number", "textarea"]),
        unit: z.string().trim().max(20).optional(),
      }),
    )
    .min(1)
    .max(30),
});

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { userId, response } = await requireUserId();
  if (response) return response;
  const { organizationId } = await context.params;
  try {
    await requireClinicAccess({ userId, organizationId, permission: "clinical:read" });
    const existing = await prisma.consultationTemplate.findMany({
      where: { organizationId, active: true },
      orderBy: [{ specialty: "asc" }, { name: "asc" }],
    });
    if (existing.length > 0) {
      return NextResponse.json({ templates: existing });
    }
    return NextResponse.json({
      templates: DEFAULT_CONSULTATION_TEMPLATES.map((template, index) => ({
        id: `default-${index}`,
        organizationId,
        active: true,
        isDefault: true,
        ...template,
      })),
    });
  } catch (error) {
    return mapClinicError(
      error,
      "Unable to load consultation templates.",
      "Consultation template list failed.",
    );
  }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = checkSameOrigin(request);
  if (originError) return originError;
  const { userId, response } = await requireUserId();
  if (response) return response;
  const { organizationId } = await context.params;
  const parsed = await parseJson(request, templateSchema, "Invalid consultation template details.");
  if (parsed.response) return parsed.response;

  try {
    await requireClinicAccess({ userId, organizationId, permission: "clinical:write" });
    const template = await prisma.$transaction(async (transaction) => {
      const created = await transaction.consultationTemplate.create({
        data: {
          organizationId,
          specialty: parsed.data.specialty,
          name: parsed.data.name,
          fields: parsed.data.fields,
        },
      });
      await writeAuditLog(transaction, {
        organizationId,
        actorId: userId,
        action: "consultation_template.created",
        entityType: "consultation_template",
        entityId: created.id,
        metadata: { specialty: created.specialty, name: created.name },
      });
      return created;
    });
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return mapClinicError(
      error,
      "Unable to create consultation template.",
      "Consultation template creation failed.",
    );
  }
}
