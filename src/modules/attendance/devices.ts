import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function generateSecretToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

export function hashSecret(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}

export function verifySecret(provided: string | null | undefined, expectedHash: string) {
  if (!provided || !expectedHash) return false;
  const providedBytes = Buffer.from(hashSecret(provided), "hex");
  const expectedBytes = Buffer.from(expectedHash, "hex");
  return (
    providedBytes.length === expectedBytes.length &&
    timingSafeEqual(providedBytes, expectedBytes)
  );
}
