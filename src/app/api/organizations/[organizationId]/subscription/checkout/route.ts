import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSameOrigin, mapClinicError, parseJson, requireUserId } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { requireClinicAccess } from "@/lib/tenant-access";
import { toMinorUnits } from "@/modules/billing/money";
import { createRazorpayOrder } from "@/modules/payments/razorpay";

const checkoutSchema = z.object({
  planId: z.string().min(1),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
  idempotencyKey: z.string().min(8).max(120),
});

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const originError = checkSameOrigin(request);
  if (originError) return originError;
  const { userId, response } = await requireUserId();
  if (response) return response;
  const { organizationId } = await context.params;
  const parsed = await parseJson(request, checkoutSchema, "Invalid subscription checkout request.");
  if (parsed.response) return parsed.response;

  try {
    await requireClinicAccess({ userId, organizationId, permission: "subscription:manage" });
    const [subscription, plan] = await Promise.all([
      prisma.organizationSubscription.findUnique({ where: { organizationId } }),
      prisma.subscriptionPlan.findFirst({ where: { id: parsed.data.planId, active: true } }),
    ]);
    if (!subscription || !plan) {
      return NextResponse.json({ error: "Subscription or plan not found." }, { status: 404 });
    }
    const price = parsed.data.billingCycle === "ANNUAL" ? plan.annualPrice : plan.monthlyPrice;
    const amountPaise = toMinorUnits(price.toNumber());
    if (amountPaise <= 0) {
      return NextResponse.json({ error: "Select a paid plan to initiate checkout." }, { status: 400 });
    }

    const invoiceNumber = `SUB-${Date.now()}-${parsed.data.idempotencyKey.slice(0, 6).toUpperCase()}`;
    const invoice = await prisma.subscriptionInvoice.create({
      data: {
        subscriptionId: subscription.id,
        organizationId,
        invoiceNumber,
        amount: price,
        status: "ISSUED",
        dueAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
    const order = await createRazorpayOrder({
      amountPaise,
      receipt: invoice.invoiceNumber,
      idempotencyKey: parsed.data.idempotencyKey,
      notes: {
        type: "SAAS_SUBSCRIPTION",
        organizationId,
        subscriptionInvoiceId: invoice.id,
        planId: plan.id,
        billingCycle: parsed.data.billingCycle,
      },
    });
    await prisma.subscriptionPayment.create({
      data: {
        invoiceId: invoice.id,
        provider: "RAZORPAY",
        idempotencyKey: parsed.data.idempotencyKey,
        amount: price,
        status: "PENDING",
      },
    });

    return NextResponse.json({
      invoiceId: invoice.id,
      orderId: order.id,
      amountPaise,
      currency: "INR",
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (error) {
    return mapClinicError(
      error,
      "Unable to start subscription checkout.",
      "Subscription checkout failed.",
    );
  }
}
