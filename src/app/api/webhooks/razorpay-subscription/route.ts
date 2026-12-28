import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { toMinorUnits } from "@/modules/billing/money";
import { verifyRazorpayWebhook } from "@/modules/payments/razorpay";

const eventSchema = z.object({
  event: z.string(),
  payload: z.object({
    payment: z
      .object({
        entity: z
          .object({
            id: z.string().min(1),
            amount: z.number().int().positive().optional(),
            currency: z.string().optional(),
            notes: z
              .object({
                type: z.string().optional(),
                subscriptionInvoiceId: z.string().optional(),
                planId: z.string().optional(),
                billingCycle: z.enum(["MONTHLY", "ANNUAL"]).optional(),
              })
              .optional(),
          })
          .optional(),
      })
      .optional(),
  }),
});

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (rawBody.length > 1_000_000) {
    return NextResponse.json({ error: "Webhook payload is too large." }, { status: 413 });
  }
  if (!verifyRazorpayWebhook(rawBody, request.headers.get("x-razorpay-signature"))) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }
  const eventId = request.headers.get("x-razorpay-event-id");
  if (!eventId || eventId.length > 200) {
    return NextResponse.json({ error: "Missing webhook event identifier." }, { status: 400 });
  }
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }
  const parsed = eventSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }
  const { event, payload } = parsed.data;
  const paymentEntity = payload.payment?.entity;

  try {
    const duplicate = await prisma.subscriptionWebhookEvent.findUnique({
      where: { provider_eventId: { provider: "RAZORPAY", eventId } },
    });
    if (duplicate) return NextResponse.json({ received: true, duplicate: true });

    if (
      event === "payment.captured" &&
      paymentEntity?.notes?.type === "SAAS_SUBSCRIPTION" &&
      paymentEntity.notes.subscriptionInvoiceId
    ) {
      const invoiceId = paymentEntity.notes.subscriptionInvoiceId;
      const invoice = await prisma.subscriptionInvoice.findUnique({
        where: { id: invoiceId },
        include: { subscription: true },
      });
      if (!invoice) {
        return NextResponse.json({ error: "Subscription invoice not found." }, { status: 404 });
      }
      if (
        paymentEntity.amount !== toMinorUnits(invoice.amount.toNumber()) ||
        paymentEntity.currency !== "INR"
      ) {
        return NextResponse.json({ error: "Captured amount mismatch." }, { status: 400 });
      }
      const billingCycle = paymentEntity.notes.billingCycle ?? "MONTHLY";
      const days = billingCycle === "ANNUAL" ? 365 : 30;
      const now = new Date();
      const endsAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
      const graceEndsAt = new Date(endsAt.getTime() + 7 * 24 * 60 * 60 * 1000);

      await prisma.$transaction(
        async (transaction) => {
          await transaction.subscriptionWebhookEvent.create({
            data: { provider: "RAZORPAY", eventId },
          });
          await transaction.subscriptionInvoice.update({
            where: { id: invoice.id },
            data: { status: "PAID" },
          });
          await transaction.subscriptionPayment.updateMany({
            where: { invoiceId: invoice.id, status: "PENDING" },
            data: { status: "COMPLETED", providerPaymentId: paymentEntity.id },
          });
          await transaction.organizationSubscription.update({
            where: { id: invoice.subscriptionId },
            data: {
              status: "ACTIVE",
              billingCycle,
              ...(paymentEntity.notes?.planId ? { planId: paymentEntity.notes.planId } : {}),
              endsAt,
              graceEndsAt,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return NextResponse.json({ received: true });
    }

    await prisma.subscriptionWebhookEvent.create({
      data: { provider: "RAZORPAY", eventId },
    });
    return NextResponse.json({ received: true, ignored: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ received: true, duplicate: true });
    }
    console.error(
      "Subscription webhook processing failed.",
      error instanceof Error ? error.name : "Unknown error",
    );
    return NextResponse.json({ error: "Unable to process subscription webhook." }, { status: 500 });
  }
}
