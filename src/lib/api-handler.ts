import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { EntitlementLimitError } from "@/lib/entitlements";
import { isSameOrigin } from "@/lib/http-security";
import { getAuthenticatedUserId, TenantAuthorizationError } from "@/lib/tenant-access";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function checkSameOrigin(request: Request) {
  if (
    !isSameOrigin(
      request.headers.get("origin"),
      process.env.BETTER_AUTH_URL,
      process.env.ALLOWED_ORIGINS,
    )
  ) {
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  }
  return null;
}

export async function requireUserId() {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return {
      userId: null,
      response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }
  return { userId, response: null };
}

export async function parseJson<T extends z.ZodTypeAny>(
  request: Request,
  schema: T,
  errorMessage = "Invalid request details.",
): Promise<{ data: z.infer<T>; response: null } | { data: null; response: NextResponse }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { data: null, response: NextResponse.json({ error: errorMessage }, { status: 400 }) };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return { data: null, response: NextResponse.json({ error: errorMessage }, { status: 400 }) };
  }
  return { data: parsed.data, response: null };
}

export function mapClinicError(error: unknown, fallbackMessage: string, logLabel: string) {
  if (error instanceof HttpError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof TenantAuthorizationError || error instanceof EntitlementLimitError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return NextResponse.json({ error: "A matching record already exists." }, { status: 409 });
    }
    if (error.code === "P2034") {
      return NextResponse.json({ error: "State changed concurrently. Please retry." }, { status: 409 });
    }
  }
  console.error(logLabel, error instanceof Error ? error.name : "Unknown error");
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
