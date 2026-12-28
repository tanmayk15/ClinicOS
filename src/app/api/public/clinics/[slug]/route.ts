import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { slug } = await context.params;
  const organization = await prisma.organization.findUnique({
    where: { slug },
    select: {
      name: true,
      slug: true,
      branches: {
        select: {
          id: true,
          name: true,
          timezone: true,
          doctors: {
            where: { active: true },
            select: { id: true, name: true, specialization: true },
            orderBy: { name: "asc" },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!organization) {
    return NextResponse.json({ error: "Clinic not found." }, { status: 404 });
  }
  return NextResponse.json({ clinic: organization });
}
