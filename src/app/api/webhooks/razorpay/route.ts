import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/tenant-access";
import { fromMinorUnits, toMinorUnits } from "@/modules/billing/money";
import { verifyRazorpayWebhook } from "@/modules/payments/razorpay";
import { enqueuePaymentReceipt } from "@/modules/notifications/queue";

const eventSchema = z.object({
  event: z.string(),
  payload: z.object({
    payment: z.object({
      entity: z.object({
        id: z.string().min(1),
        order_id: z.string().min(1).optional(),
        amount: z.number().int().positive().optional(),
        currency: z.string().optional(),
      }).optional(),
    }).optional(),
    refund: z.object({
      entity: z.object({
        id: z.string().min(1),
        payment_id: z.string().min(1).optional(),
        amount: z.number().int().positive().optional(),
      }).optional(),
    }).optional(),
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
  if (!parsed.success) return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  const { event, payload } = parsed.data;

  try {
    const alreadyProcessed = await prisma.paymentWebhookEvent.findUnique({
      where: { provider_eventId: { provider: "RAZORPAY", eventId } },
    });
    if (alreadyProcessed) return NextResponse.json({ received: true, duplicate: true });

    if (event === "payment.captured" || event === "payment.failed") {
      const paymentEntity = payload.payment?.entity;
      if (!paymentEntity?.order_id) {
        return NextResponse.json({ error: "Payment event is missing its order reference." }, { status: 400 });
      }
      const checkout = await prisma.paymentTransaction.findFirst({
        where: { provider: "RAZORPAY", orderId: paymentEntity.order_id },
        include: {
          invoice: {
            include: {
              patient: {
                select: {
                  email: true,
                  mobile: true,
                  allowEmailNotifications: true,
                  allowSmsNotifications: true,
                  allowWhatsAppNotifications: true,
                },
              },
            },
          },
        },
      });
      if (!checkout) return NextResponse.json({ error: "Checkout order not found." }, { status: 404 });

      if (event === "payment.captured") {
        if (
          paymentEntity.amount !== toMinorUnits(checkout.amount.toNumber()) ||
          paymentEntity.currency !== "INR"
        ) {
          return NextResponse.json({ error: "Captured payment amount does not match checkout." }, { status: 400 });
        }
        await prisma.$transaction(
          async (transaction) => {
            await transaction.paymentWebhookEvent.create({
              data: { provider: "RAZORPAY", eventId },
            });
            const latestCheckout = await transaction.paymentTransaction.findUniqueOrThrow({
              where: { id: checkout.id },
            });
            if (latestCheckout.status === "PAID") return;
            const payment = await transaction.payment.create({
              data: {
                invoiceId: checkout.invoiceId,
                amount: fromMinorUnits(paymentEntity.amount!),
                method: "ONLINE",
                reference: paymentEntity.id,
                idempotencyKey: `razorpay:${paymentEntity.id}`,
                status: "COMPLETED",
              },
            });
            await transaction.paymentTransaction.update({
              where: { id: checkout.id },
              data: { status: "PAID", providerPaymentId: paymentEntity.id },
            });
            const totalPaid = await transaction.payment.aggregate({
              where: { invoiceId: checkout.invoiceId, status: "COMPLETED" },
              _sum: { amount: true },
            });
            const invoiceStatus =
              toMinorUnits(totalPaid._sum.amount?.toNumber() ?? 0) >=
              toMinorUnits(checkout.invoice.total.toNumber())
                ? "PAID"
                : "PARTIALLY_PAID";
            await transaction.invoice.update({
              where: { id: checkout.invoiceId },
              data: { status: invoiceStatus },
            });
            await enqueuePaymentReceipt(transaction, {
              organizationId: checkout.invoice.organizationId,
              patient: checkout.invoice.patient,
              invoiceNumber: checkout.invoice.invoiceNumber,
              amount: payment.amount.toFixed(2),
            });
            await writeAuditLog(transaction, {
              organizationId: checkout.invoice.organizationId,
              actorId: "SYSTEM:RAZORPAY",
              action: "payment.captured",
              entityType: "payment",
              entityId: payment.id,
              metadata: { invoiceId: checkout.invoiceId, providerPaymentId: paymentEntity.id },
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } else {
        await prisma.$transaction(async (transaction) => {
          await transaction.paymentWebhookEvent.create({
            data: { provider: "RAZORPAY", eventId },
          });
          await transaction.paymentTransaction.updateMany({
            where: { id: checkout.id, status: { not: "PAID" } },
            data: { status: "FAILED" },
          });
        });
      }
      return NextResponse.json({ received: true });
    }

    if (event === "refund.processed" || event === "refund.failed") {
      const refundEntity = payload.refund?.entity;
      if (!refundEntity?.id) {
        return NextResponse.json({ error: "Refund event is missing its refund reference." }, { status: 400 });
      }
      const refund = await prisma.refund.findFirst({
        where: { providerRefundId: refundEntity.id },
        include: { invoice: true },
      });
      if (!refund) return NextResponse.json({ error: "Refund record not found." }, { status: 404 });
      if (refundEntity.amount !== undefined && refundEntity.amount !== toMinorUnits(refund.amount.toNumber())) {
        return NextResponse.json({ error: "Refund amount does not match the recorded request." }, { status: 400 });
      }
      await prisma.$transaction(
        async (transaction) => {
          await transaction.paymentWebhookEvent.create({
            data: { provider: "RAZORPAY", eventId },
          });
          const nextStatus = event === "refund.processed" ? "REFUNDED" : "FAILED";
          const updated = await transaction.refund.updateMany({
            where: { id: refund.id, status: { not: "REFUNDED" } },
            data: { status: nextStatus },
          });
          if (updated.count === 0) return;
          if (nextStatus === "REFUNDED") {
            const [refunded, paid] = await Promise.all([
              transaction.refund.aggregate({
                where: { invoiceId: refund.invoiceId, status: "REFUNDED" },
                _sum: { amount: true },
              }),
              transaction.payment.aggregate({
                where: { invoiceId: refund.invoiceId, status: "COMPLETED" },
                _sum: { amount: true },
              }),
            ]);
            const refundedPaise = toMinorUnits(refunded._sum.amount?.toNumber() ?? 0);
            const paidPaise = toMinorUnits(paid._sum.amount?.toNumber() ?? 0);
            if (paidPaise > 0) {
              await transaction.invoice.update({
                where: { id: refund.invoiceId },
                data: { status: refundedPaise >= paidPaise ? "REFUNDED" : "PARTIALLY_REFUNDED" },
              });
            }
          }
          await writeAuditLog(transaction, {
            organizationId: refund.invoice.organizationId,
            actorId: "SYSTEM:RAZORPAY",
            action: nextStatus === "REFUNDED" ? "refund.processed" : "refund.failed",
            entityType: "refund",
            entityId: refund.id,
            metadata: { providerRefundId: refundEntity.id },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return NextResponse.json({ received: true });
    }

    await prisma.paymentWebhookEvent.create({
      data: { provider: "RAZORPAY", eventId },
    });
    return NextResponse.json({ received: true, ignored: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ received: true, duplicate: true });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json({ error: "Payment state changed; retry this webhook." }, { status: 503 });
    }
    console.error("Razorpay webhook processing failed.", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Unable to process payment webhook." }, { status: 500 });
  }
}
