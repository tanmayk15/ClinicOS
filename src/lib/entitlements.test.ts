import { describe, expect, it } from "vitest";
import { evaluateSubscriptionAccess } from "./entitlements";

describe("subscription expiry enforcement", () => {
  const now = new Date("2026-12-27T12:00:00.000Z");

  it("allows active and trial subscriptions within term", () => {
    expect(
      evaluateSubscriptionAccess(
        { status: "ACTIVE", endsAt: new Date("2027-01-10T00:00:00.000Z"), graceEndsAt: null },
        now,
      ),
    ).toBe("ACTIVE");
    expect(
      evaluateSubscriptionAccess({ status: "TRIAL", endsAt: null, graceEndsAt: null }, now),
    ).toBe("ACTIVE");
  });

  it("returns GRACE during grace window and READ_ONLY afterwards", () => {
    expect(
      evaluateSubscriptionAccess(
        {
          status: "ACTIVE",
          endsAt: new Date("2026-12-25T00:00:00.000Z"),
          graceEndsAt: new Date("2027-01-01T00:00:00.000Z"),
        },
        now,
      ),
    ).toBe("GRACE");
    expect(
      evaluateSubscriptionAccess(
        {
          status: "ACTIVE",
          endsAt: new Date("2026-12-10T00:00:00.000Z"),
          graceEndsAt: new Date("2026-12-17T00:00:00.000Z"),
        },
        now,
      ),
    ).toBe("READ_ONLY");
  });

  it("returns READ_ONLY for suspended, cancelled, expired, or missing subscriptions", () => {
    expect(evaluateSubscriptionAccess(null, now)).toBe("READ_ONLY");
    expect(evaluateSubscriptionAccess({ status: "EXPIRED", endsAt: null, graceEndsAt: null }, now)).toBe("READ_ONLY");
    expect(evaluateSubscriptionAccess({ status: "SUSPENDED", endsAt: null, graceEndsAt: null }, now)).toBe("READ_ONLY");
  });
});
