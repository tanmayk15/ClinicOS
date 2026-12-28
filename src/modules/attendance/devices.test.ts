import { describe, expect, it } from "vitest";
import { generateSecretToken, hashSecret, verifySecret } from "./devices";

describe("device and invitation secret helpers", () => {
  it("verifies matching secrets and rejects wrong or empty values", () => {
    const token = generateSecretToken(32);
    const hash = hashSecret(token);
    expect(verifySecret(token, hash)).toBe(true);
    expect(verifySecret(`${token}x`, hash)).toBe(false);
    expect(verifySecret("", hash)).toBe(false);
    expect(verifySecret(null, hash)).toBe(false);
  });
});
