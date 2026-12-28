import { timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deliverNotification, notificationRetryDelayMs } from "@/modules/notifications/queue";

type ClaimedJob = {
  id: string;
  channel: string;
  recipient: string;
  template: string;
  payload: Prisma.JsonValue;
  attempts: number;
};

function authorized(request: Request) {
  const configured = process.env.NOTIFICATION_WORKER_SECRET;
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!configured || !provided) return false;
  const expectedBytes = Buffer.from(configured);
  const providedBytes = Buffer.from(provided);
  return expectedBytes.length === providedBytes.length && timingSafeEqual(expectedBytes, providedBytes);
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Worker authentication failed." }, { status: 401 });
  }

  const jobs = await prisma.$transaction(async (transaction) => {
    const claimed = await transaction.$queryRaw<ClaimedJob[]>`
      SELECT "id", "channel", "recipient", "template", "payload", "attempts"
      FROM "NotificationJob"
      WHERE ("status" = 'QUEUED' OR "status" = 'PROCESSING')
        AND "attempts" < 5
        AND "nextAttemptAt" <= NOW()
      ORDER BY "nextAttemptAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 10
    `;
    for (const job of claimed) {
      await transaction.notificationJob.update({
        where: { id: job.id },
        data: {
          status: "PROCESSING",
          attempts: { increment: 1 },
          nextAttemptAt: new Date(Date.now() + 5 * 60 * 1000),
        },
      });
    }
    return claimed.map((job) => ({ ...job, attempts: job.attempts + 1 }));
  });

  let delivered = 0;
  let failed = 0;
  for (const job of jobs) {
    try {
      const provider = await deliverNotification({
        id: job.id,
        channel: job.channel,
        recipient: job.recipient,
        template: job.template,
        payload: job.payload,
      });
      await prisma.$transaction(async (transaction) => {
        await transaction.notificationJob.update({
          where: { id: job.id },
          data: { status: "DELIVERED", lastError: null },
        });
        await transaction.notificationDeliveryLog.create({
          data: { jobId: job.id, provider, status: "DELIVERED", deliveredAt: new Date() },
        });
      });
      delivered += 1;
    } catch (error) {
      const attempts = job.attempts;
      const status = attempts >= 5 ? "FAILED" : "QUEUED";
      await prisma.$transaction(async (transaction) => {
        await transaction.notificationJob.update({
          where: { id: job.id },
          data: {
            status,
            nextAttemptAt: new Date(Date.now() + notificationRetryDelayMs(attempts)),
            lastError: error instanceof Error ? error.name : "UnknownError",
          },
        });
        await transaction.notificationDeliveryLog.create({
          data: {
            jobId: job.id,
            provider: job.channel,
            status,
            errorCode: error instanceof Error ? error.name : "UnknownError",
          },
        });
      });
      failed += 1;
    }
  }
  return NextResponse.json({ claimed: jobs.length, delivered, failed });
}
