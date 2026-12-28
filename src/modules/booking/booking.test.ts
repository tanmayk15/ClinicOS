import { describe, expect, it } from "vitest";
import { computeAvailableSlots } from "./slots";
import { generateOtpCode, hashOtpCode, signBookingSession, verifyBookingSession, verifyOtpCode } from "./otp";

describe("public booking OTP and slots", () => {
  it("hashes, verifies, and rejects wrong OTP codes", () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);
    const hash = hashOtpCode("+919876543210", code);
    expect(verifyOtpCode("+919876543210", code, hash)).toBe(true);
    expect(verifyOtpCode("+919876543210", "000000", hash)).toBe(code === "000000");
  });

  it("signs and verifies booking session tokens", () => {
    const token = signBookingSession("+919876543210", 60);
    expect(verifyBookingSession(token)).toEqual({ mobile: "+919876543210" });
    expect(verifyBookingSession(`${token}tampered`)).toBeNull();
  });

  it("filters overlapping busy intervals and past slots in branch timezone", () => {
    const slots = computeAvailableSlots({
      date: "2026-12-28",
      timezone: "Asia/Kolkata",
      windows: [{ startsAt: "09:00", endsAt: "10:30" }],
      busy: [
        {
          startsAt: new Date("2026-12-28T04:00:00.000Z"), // 09:30 IST
          endsAt: new Date("2026-12-28T04:30:00.000Z"),   // 10:00 IST
        },
      ],
      slotMinutes: 30,
      now: new Date("2026-12-27T00:00:00.000Z"),
    });
    expect(slots.map((slot) => slot.label)).toEqual(["09:00 – 09:30", "10:00 – 10:30"]);
  });
});
