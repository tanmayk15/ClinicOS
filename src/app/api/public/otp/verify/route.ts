import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJson } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import {
  BOOKING_COOKIE_NAME,
  normalizeMobile,
  signBookingSession,
  verifyOtpCode,
} from "@/modules/booking/otp";

const verifySchema = z.object({
  mobile: z.string().trim().min(8).max(20),
  code: z.string().trim().regex(/^\d{6}$/),
});

export async function POST(request: Request) {
  const parsed = await parseJson(request, verifySchema, "Enter the 6-digit verification code.");
  if (parsed.response) return parsed.response;

  const mobile = normalizeMobile(parsed.data.mobile);
  const challenge = await prisma.otpChallenge.findFirst({
    where: {
      mobile,
      purpose: "PUBLIC_BOOKING",
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });
  if (!challenge) {
    return NextResponse.json({ error: "Verification code expired or not found." }, { status: 400 });
  }
  if (challenge.attempts >= 5) {
    return NextResponse.json({ error: "Too many incorrect attempts. Request a new code." }, { status: 429 });
  }

  const ok = verifyOtpCode(mobile, parsed.data.code, challenge.codeHash);
  if (!ok) {
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
    });
    return NextResponse.json({ error: "Incorrect verification code." }, { status: 401 });
  }

  await prisma.otpChallenge.update({
    where: { id: challenge.id },
    data: { consumedAt: new Date() },
  });

  const response = NextResponse.json({ verified: true, mobile });
  response.cookies.set(BOOKING_COOKIE_NAME, signBookingSession(mobile, 30 * 60), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 30 * 60,
  });
  return response;
}
