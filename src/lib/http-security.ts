export function isSameOrigin(
  requestOrigin: string | null,
  configuredOrigin: string | undefined,
  extraAllowedOrigins?: string,
) {
  if (!requestOrigin) return false;
  const allowed = new Set<string>();
  const addOrigin = (candidate: string | undefined) => {
    if (!candidate) return;
    try {
      allowed.add(new URL(candidate.trim()).origin);
    } catch {
      // Ignore malformed origin entries.
    }
  };
  addOrigin(configuredOrigin);
  if (extraAllowedOrigins) {
    for (const entry of extraAllowedOrigins.split(",")) {
      addOrigin(entry);
    }
  }
  if (!allowed.size) return false;

  try {
    return allowed.has(new URL(requestOrigin).origin);
  } catch {
    return false;
  }
}
