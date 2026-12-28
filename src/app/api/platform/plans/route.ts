import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSameOrigin, mapClinicError, parseJson } from "@/lib/api-handler";
import { PlatformAuthorizationError, requirePlatformAdmin } from "@/lib/platform-auth";
import { prisma } from "@/lib/prisma";

const planSchema = z.object({
  name: z.string().trim().min(2).max(60),
  monthlyPrice: z.number().min(0),
  annualPrice: z.number().min(0),
  maxBranches: z.number().int().min(1),
  maxDoctors: z.number().int().min(1),
  maxStaff: z.number().int().min(1),
  features: z.array(z.string().trim().min(1)).default(["CLINIC_CORE"]),
  active: z.boolean().optional(),
});

const patchPlanSchema = planSchema.partial().extend({ id: z.string().min(1) });

export async function GET() {
  try {
    const authResult = await requirePlatformAdmin();
    if (!authResult.user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const plans = await prisma.subscriptionPlan.findMany({
      orderBy: { monthlyPrice: "asc" },
    });
    return NextResponse.json({ plans });
  } catch (error) {
    if (error instanceof PlatformAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return mapClinicError(error, "Unable to load subscription plans.", "Platform plans GET failed.");
  }
}

export async function POST(request: Request) {
  const originError = checkSameOrigin(request);
  if (originError) return originError;
  const parsed = await parseJson(request, planSchema, "Invalid plan details.");
  if (parsed.response) return parsed.response;

  try {
    const authResult = await requirePlatformAdmin();
    if (!authResult.user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const plan = await prisma.subscriptionPlan.create({
      data: {
        name: parsed.data.name,
        monthlyPrice: parsed.data.monthlyPrice,
        annualPrice: parsed.data.annualPrice,
        maxBranches: parsed.data.maxBranches,
        maxDoctors: parsed.data.maxDoctors,
        maxStaff: parsed.data.maxStaff,
        features: parsed.data.features,
        active: parsed.data.active ?? true,
      },
    });
    return NextResponse.json({ plan }, { status: 201 });
  } catch (error) {
    if (error instanceof PlatformAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return mapClinicError(error, "Unable to create plan.", "Platform plans POST failed.");
  }
}

export async function PATCH(request: Request) {
  const originError = checkSameOrigin(request);
  if (originError) return originError;
  const parsed = await parseJson(request, patchPlanSchema, "Invalid plan update.");
  if (parsed.response) return parsed.response;

  try {
    const authResult = await requirePlatformAdmin();
    if (!authResult.user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const { id, ...updates } = parsed.data;
    const plan = await prisma.subscriptionPlan.update({
      where: { id },
      data: updates,
    });
    return NextResponse.json({ plan });
  } catch (error) {
    if (error instanceof PlatformAuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return mapClinicError(error, "Unable to update plan.", "Platform plans PATCH failed.");
  }
}
