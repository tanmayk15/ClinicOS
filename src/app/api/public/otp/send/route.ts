import { NextResponse } from "next/server";
import { z } from "zod";
import { parseJson } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { generateOtpCode, hashOtpCode, normalizeMobile } from "@/modules/booking/otp";

const sendSchema = z.object({
  mobile: z.string().trim().min(8).max(20),
});

export async function POST(request: Request) {
  const parsed = await parseJson(request, sendSchema, "Enter a valid mobile number.");
  if (parsed.response) return parsed.response;

  const mobile = normalizeMobile(parsed.data.mobile);
  if (mobile.length < 10 || mobile.length > 15) {
    return NextResponse.json({ error: "Enter a valid mobile number." }, { status: 400 });
  }

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentCount = await prisma.otpChallenge.count({
    where: { mobile, purpose: "PUBLIC_BOOKING", createdAt: { gte: oneHourAgo } },
  });
  if (recentCount >= 5) {
    return NextResponse.json(
      { error: "Too many verification codes requested. Please try again later." },
      { status: 429 },
    );
  }

  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await prisma.otpChallenge.create({
    data: {
      mobile,
      purpose: "PUBLIC_BOOKING",
      codeHash: hashOtpCode(mobile, code),
      expiresAt,
    },
  });

  const smsUrl = process.env.SMS_API_URL;
  const smsToken = process.env.SMS_API_TOKEN;
  if (smsUrl && smsToken) {
    const response = await fetch(smsUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${smsToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        to: mobile,
        from: process.env.SMS_FROM,
        message: `Your ClinicOS verification code is ${code}. Valid for 10 minutes.`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return NextResponse.json({ error: "Unable to send verification code." }, { status: 502 });
    }
  } else if (process.env.NODE_ENV !== "production") {
    console.info(`Development booking OTP for ${mobile}: ${code}`);
  } else {
    return NextResponse.json({ error: "SMS verification is not configured." }, { status: 503 });
  }

  return NextResponse.json({ sent: true, expiresInSeconds: 600 });
}
