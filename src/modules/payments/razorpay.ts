import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export class PaymentProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentProviderError";
  }
}

function credentials() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new PaymentProviderError("Razorpay is not configured.");
  }
  return { keyId, keySecret };
}

function authorizationHeader(keyId: string, keySecret: string) {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

export function rupeesToPaise(value: string | number) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001) {
    throw new PaymentProviderError("Amount must be a positive value with at most two decimal places.");
  }
  return Math.round(amount * 100);
}

export async function createRazorpayOrder(input: {
  receipt: string;
  amountPaise: number;
  idempotencyKey: string;
  notes?: Record<string, string>;
}) {
  const { keyId, keySecret } = credentials();
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: authorizationHeader(keyId, keySecret),
      "Content-Type": "application/json",
      "X-Razorpay-Idempotency-Key": input.idempotencyKey,
    },
    body: JSON.stringify({
      amount: input.amountPaise,
      currency: "INR",
      receipt: input.receipt,
      notes: { clinicOSReference: input.idempotencyKey, ...input.notes },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new PaymentProviderError(`Razorpay order request failed with HTTP ${response.status}.`);
  }
  const schema = z.object({
    id: z.string().min(1),
    amount: z.number().int(),
    currency: z.string(),
    status: z.string(),
  });
  const parsed = schema.safeParse(await response.json());
  if (!parsed.success || parsed.data.amount !== input.amountPaise || parsed.data.currency !== "INR") {
    throw new PaymentProviderError("Razorpay returned an invalid order response.");
  }
  return parsed.data;
}

export function verifyRazorpayWebhook(body: string, signature: string | null) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(body).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function createRazorpayRefund(paymentId: string, amountPaise: number, idempotencyKey: string) {
  const { keyId, keySecret } = credentials();
  const response = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`,
    {
      method: "POST",
      headers: {
        Authorization: authorizationHeader(keyId, keySecret),
        "Content-Type": "application/json",
        "X-Razorpay-Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({ amount: amountPaise, notes: { clinicOSReference: idempotencyKey } }),
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!response.ok) {
    throw new PaymentProviderError(`Razorpay refund request failed with HTTP ${response.status}.`);
  }
  const parsed = z.object({ id: z.string().min(1), status: z.string() }).safeParse(await response.json());
  if (!parsed.success) throw new PaymentProviderError("Razorpay returned an invalid refund response.");
  return parsed.data;
}
