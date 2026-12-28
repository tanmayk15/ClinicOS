import { describe, expect, it } from "vitest";
import { formatNotificationText, notificationRetryDelayMs } from "./queue";

describe("notification retries", () => {
  it("backs off exponentially and caps the delay", () => {
    expect(notificationRetryDelayMs(1)).toBe(60_000);
    expect(notificationRetryDelayMs(3)).toBe(240_000);
    expect(notificationRetryDelayMs(20)).toBe(6 * 60 * 60 * 1000);
  });

  it("formats appointment times using the branch timezone", () => {
    const text = formatNotificationText({
      template: "APPOINTMENT_CONFIRMED",
      payload: {
        startsAt: "2026-12-27T05:00:00.000Z",
        branchName: "Indiranagar",
        branchTimezone: "Asia/Kolkata",
        doctorName: "Dr. Rao",
      },
    });
    expect(text).toContain("10:30");
    expect(text).toContain("Indiranagar");
  });
});
