import { describe, expect, it } from "vitest";
import { isSameOrigin } from "./http-security";

describe("same-origin request validation", () => {
  it("accepts matching origins independent of trailing paths", () => {
    expect(isSameOrigin("https://clinic.example", "https://clinic.example/")).toBe(true);
    expect(
      isSameOrigin(
        "http://127.0.0.1:3000",
        "http://localhost:3000",
        "http://127.0.0.1:3000, https://preview.clinic.example",
      ),
    ).toBe(true);
  });

  it("rejects missing, malformed, or foreign origins", () => {
    expect(isSameOrigin(null, "https://clinic.example")).toBe(false);
    expect(isSameOrigin("https://attacker.example", "https://clinic.example")).toBe(false);
    expect(isSameOrigin("not-a-url", "https://clinic.example")).toBe(false);
    expect(isSameOrigin("https://clinic.example", undefined)).toBe(false);
  });
});
