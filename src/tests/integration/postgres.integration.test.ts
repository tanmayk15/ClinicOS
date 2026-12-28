import { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { assertCanCreateWithClient, EntitlementLimitError } from "../../lib/entitlements";
import { recordAttendance } from "../../modules/attendance/workflow";

const testDbUrl = process.env.DATABASE_URL_TEST;
const describePg = testDbUrl ? describe : describe.skip;

describePg("PostgreSQL integration tests", () => {
  const prisma = new PrismaClient(
    testDbUrl ? { datasources: { db: { url: testDbUrl } } } : undefined,
  );
  const createdOrgIds: string[] = [];

  afterAll(async () => {
    for (const id of createdOrgIds) {
      await prisma.organization.delete({ where: { id } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("enforces idempotent attendance device event ingestion", async () => {
    const org = await prisma.organization.create({
      data: { name: "IT Attendance Org", slug: `it-att-${Date.now()}` },
    });
    createdOrgIds.push(org.id);
    const branch = await prisma.branch.create({
      data: { organizationId: org.id, name: "Main", timezone: "Asia/Kolkata" },
    });
    const staff = await prisma.staffProfile.create({
      data: { organizationId: org.id, branchId: branch.id, name: "Staff One" },
    });

    const workDate = new Date("2026-12-27T00:00:00.000Z");
    const eventId = `it-evt-${Date.now()}`;
    const first = await prisma.$transaction((tx) =>
      recordAttendance(tx, {
        organizationId: org.id,
        branchId: branch.id,
        staffId: staff.id,
        workDate,
        action: "CHECK_IN",
        occurredAt: new Date("2026-12-27T04:00:00.000Z"),
        actorId: null,
        eventId,
        source: "DEVICE:TEST",
      }),
    );
    const second = await prisma.$transaction((tx) =>
      recordAttendance(tx, {
        organizationId: org.id,
        branchId: branch.id,
        staffId: staff.id,
        workDate,
        action: "CHECK_IN",
        occurredAt: new Date("2026-12-27T04:00:00.000Z"),
        actorId: null,
        eventId,
        source: "DEVICE:TEST",
      }),
    );

    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(second.record.id).toBe(first.record.id);
  });

  it("blocks creation when plan subscription is expired or over limit", async () => {
    const plan = await prisma.subscriptionPlan.upsert({
      where: { name: "IT_LIMIT_PLAN" },
      update: {},
      create: {
        name: "IT_LIMIT_PLAN",
        monthlyPrice: 0,
        annualPrice: 0,
        maxBranches: 1,
        maxDoctors: 1,
        maxStaff: 1,
        features: ["CLINIC_CORE"],
      },
    });
    const org = await prisma.organization.create({
      data: {
        name: "IT Limit Org",
        slug: `it-lim-${Date.now()}`,
        subscription: {
          create: {
            planId: plan.id,
            status: "ACTIVE",
            endsAt: new Date("2020-01-01T00:00:00.000Z"),
            graceEndsAt: new Date("2020-01-08T00:00:00.000Z"),
          },
        },
      },
    });
    createdOrgIds.push(org.id);

    await expect(assertCanCreateWithClient(prisma, org.id, "branches")).rejects.toBeInstanceOf(
      EntitlementLimitError,
    );
  });

  it("enforces organization-scoped consultation template uniqueness", async () => {
    const org = await prisma.organization.create({
      data: { name: "IT Template Org", slug: `it-tpl-${Date.now()}` },
    });
    createdOrgIds.push(org.id);

    await prisma.consultationTemplate.create({
      data: {
        organizationId: org.id,
        specialty: "General Medicine",
        name: "Quick Vitals",
        fields: [{ key: "bp", label: "Blood pressure", type: "text" }],
      },
    });

    await expect(
      prisma.consultationTemplate.create({
        data: {
          organizationId: org.id,
          specialty: "General Medicine",
          name: "Quick Vitals",
          fields: [{ key: "bp", label: "Blood pressure", type: "text" }],
        },
      }),
    ).rejects.toThrow();
  });
});
