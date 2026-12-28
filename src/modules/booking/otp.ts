import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const BOOKING_COOKIE_NAME = "clinicos_booking";

function signingSecret() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("BETTER_AUTH_SECRET is required for OTP signing.");
    }
    return "clinicos-dev-otp-secret";
  }
  return secret;
}

export function normalizeMobile(raw: string) {
  return raw.replace(/[^\d+]/g, "").trim();
}

export function generateOtpCode() {
  return String(randomInt(100000, 1000000));
}

export function hashOtpCode(mobile: string, code: string) {
  return createHmac("sha256", signingSecret()).update(`${mobile}:${code}`).digest("hex");
}

export function verifyOtpCode(mobile: string, code: string, expectedHash: string) {
  const actual = Buffer.from(hashOtpCode(mobile, code), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function signBookingSession(mobile: string, ttlSeconds = 30 * 60) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = Buffer.from(JSON.stringify({ mobile, exp })).toString("base64url");
  const signature = createHmac("sha256", signingSecret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyBookingSession(token: string | undefined): { mobile: string } | null {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = createHmac("sha256", signingSecret()).update(payload).digest("base64url");
  const actualBytes = Buffer.from(signature);
  const expectedBytes = Buffer.from(expected);
  if (actualBytes.length !== expectedBytes.length || !timingSafeEqual(actualBytes, expectedBytes)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      mobile?: unknown;
      exp?: unknown;
    };
    if (
      typeof parsed.mobile !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return { mobile: parsed.mobile };
  } catch {
    return null;
  }
}
