import { Prisma } from "@prisma/client";
import { sendSmtpEmail } from "./smtp";

type QueueInput = {
  organizationId: string;
  channel: "EMAIL" | "SMS" | "WHATSAPP";
  recipient: string;
  template:
    | "APPOINTMENT_CONFIRMED"
    | "APPOINTMENT_REMINDER"
    | "APPOINTMENT_CANCELLED"
    | "PAYMENT_RECEIPT"
    | "LEAVE_UPDATE";
  payload: Prisma.InputJsonValue;
  sendAt?: Date;
};

export async function enqueueNotification(
  transaction: Prisma.TransactionClient,
  input: QueueInput,
) {
  return transaction.notificationJob.create({
    data: {
      organizationId: input.organizationId,
      channel: input.channel,
      recipient: input.recipient,
      template: input.template,
      payload: input.payload,
      nextAttemptAt: input.sendAt ?? new Date(),
    },
  });
}

export async function enqueueAppointmentNotices(
  transaction: Prisma.TransactionClient,
  input: {
    organizationId: string;
    patient: {
      email: string | null;
      mobile: string | null;
      allowEmailNotifications: boolean;
      allowSmsNotifications: boolean;
      allowWhatsAppNotifications: boolean;
    };
    startsAt: Date;
    branchName: string;
    branchTimezone?: string;
    doctorName: string;
  },
) {
  const channels: Array<{ channel: QueueInput["channel"]; recipient: string }> = [];
  if (input.patient.allowEmailNotifications && input.patient.email) {
    channels.push({ channel: "EMAIL", recipient: input.patient.email });
  }
  if (input.patient.allowSmsNotifications && input.patient.mobile) {
    channels.push({ channel: "SMS", recipient: input.patient.mobile });
  }
  if (input.patient.allowWhatsAppNotifications && input.patient.mobile) {
    channels.push({ channel: "WHATSAPP", recipient: input.patient.mobile });
  }

  const payload = {
    startsAt: input.startsAt.toISOString(),
    branchName: input.branchName,
    branchTimezone: input.branchTimezone ?? "Asia/Kolkata",
    doctorName: input.doctorName,
  };
  for (const channel of channels) {
    await enqueueNotification(transaction, {
      organizationId: input.organizationId,
      ...channel,
      template: "APPOINTMENT_CONFIRMED",
      payload,
    });
    const reminderAt = new Date(input.startsAt.getTime() - 24 * 60 * 60 * 1000);
    if (reminderAt > new Date()) {
      await enqueueNotification(transaction, {
        organizationId: input.organizationId,
        ...channel,
        template: "APPOINTMENT_REMINDER",
        payload,
        sendAt: reminderAt,
      });
    }
  }
}

export async function enqueueAppointmentCancellation(
  transaction: Prisma.TransactionClient,
  input: {
    organizationId: string;
    patient: {
      email: string | null;
      mobile: string | null;
      allowEmailNotifications: boolean;
      allowSmsNotifications: boolean;
      allowWhatsAppNotifications: boolean;
    };
    startsAt: Date;
    branchName: string;
    branchTimezone?: string;
    doctorName: string;
  },
) {
  const payload = {
    startsAt: input.startsAt.toISOString(),
    branchName: input.branchName,
    branchTimezone: input.branchTimezone ?? "Asia/Kolkata",
    doctorName: input.doctorName,
  };
  const channels: Array<{ channel: QueueInput["channel"]; recipient: string }> = [];
  if (input.patient.allowEmailNotifications && input.patient.email) {
    channels.push({ channel: "EMAIL", recipient: input.patient.email });
  }
  if (input.patient.allowSmsNotifications && input.patient.mobile) {
    channels.push({ channel: "SMS", recipient: input.patient.mobile });
  }
  if (input.patient.allowWhatsAppNotifications && input.patient.mobile) {
    channels.push({ channel: "WHATSAPP", recipient: input.patient.mobile });
  }
  for (const channel of channels) {
    await enqueueNotification(transaction, {
      organizationId: input.organizationId,
      ...channel,
      template: "APPOINTMENT_CANCELLED",
      payload,
    });
  }
}

export async function enqueuePaymentReceipt(
  transaction: Prisma.TransactionClient,
  input: {
    organizationId: string;
    patient: {
      email: string | null;
      mobile: string | null;
      allowEmailNotifications: boolean;
      allowSmsNotifications: boolean;
      allowWhatsAppNotifications: boolean;
    };
    invoiceNumber: string;
    amount: string;
  },
) {
  const payload = { invoiceNumber: input.invoiceNumber, amount: input.amount };
  const channels: Array<{ channel: QueueInput["channel"]; recipient: string }> = [];
  if (input.patient.allowEmailNotifications && input.patient.email) {
    channels.push({ channel: "EMAIL", recipient: input.patient.email });
  }
  if (input.patient.allowSmsNotifications && input.patient.mobile) {
    channels.push({ channel: "SMS", recipient: input.patient.mobile });
  }
  if (input.patient.allowWhatsAppNotifications && input.patient.mobile) {
    channels.push({ channel: "WHATSAPP", recipient: input.patient.mobile });
  }
  for (const channel of channels) {
    await enqueueNotification(transaction, {
      organizationId: input.organizationId,
      ...channel,
      template: "PAYMENT_RECEIPT",
      payload,
    });
  }
}

export async function enqueueLeaveUpdate(
  transaction: Prisma.TransactionClient,
  input: {
    organizationId: string;
    recipient: string;
    status: "APPROVED" | "REJECTED";
    startsAt: Date;
    endsAt: Date;
    branchTimezone?: string;
  },
) {
  return enqueueNotification(transaction, {
    organizationId: input.organizationId,
    channel: "EMAIL",
    recipient: input.recipient,
    template: "LEAVE_UPDATE",
    payload: {
      status: input.status,
      startsAt: input.startsAt.toISOString(),
      endsAt: input.endsAt.toISOString(),
      branchTimezone: input.branchTimezone ?? "Asia/Kolkata",
    },
  });
}

function safeTimezone(candidate: unknown) {
  if (typeof candidate === "string" && candidate.trim()) {
    try {
      new Intl.DateTimeFormat("en-IN", { timeZone: candidate });
      return candidate;
    } catch {
      return "Asia/Kolkata";
    }
  }
  return "Asia/Kolkata";
}

export function formatNotificationText(job: { template: string; payload: Prisma.JsonValue }) {
  const payload =
    job.payload && typeof job.payload === "object" && !Array.isArray(job.payload)
      ? job.payload
      : {};
  const timeZone = safeTimezone(payload.branchTimezone);
  const branch = typeof payload.branchName === "string" ? payload.branchName : "your clinic";
  const doctor = typeof payload.doctorName === "string" ? payload.doctorName : "your doctor";
  const time =
    typeof payload.startsAt === "string"
      ? new Date(payload.startsAt).toLocaleString("en-IN", { timeZone })
      : "";
  if (job.template === "LEAVE_UPDATE") {
    const status = payload.status === "APPROVED" ? "approved" : "rejected";
    const startsAt =
      typeof payload.startsAt === "string"
        ? new Date(payload.startsAt).toLocaleDateString("en-IN", { timeZone })
        : "";
    const endsAt =
      typeof payload.endsAt === "string"
        ? new Date(payload.endsAt).toLocaleDateString("en-IN", { timeZone })
        : "";
    return `Your leave request from ${startsAt} to ${endsAt} has been ${status}.`;
  }
  if (job.template === "APPOINTMENT_CANCELLED") {
    return `Your appointment at ${branch} with ${doctor} for ${time} has been cancelled.`;
  }
  if (job.template === "PAYMENT_RECEIPT") {
    const number = typeof payload.invoiceNumber === "string" ? payload.invoiceNumber : "your invoice";
    const amount = typeof payload.amount === "string" ? payload.amount : "";
    return `Payment received for ${number}: INR ${amount}. Thank you.`;
  }
  return job.template === "APPOINTMENT_REMINDER"
    ? `Reminder: your appointment at ${branch} with ${doctor} is scheduled for ${time}.`
    : `Your appointment at ${branch} with ${doctor} is confirmed for ${time}.`;
}

export async function deliverNotification(job: {
  id: string;
  channel: string;
  recipient: string;
  template: string;
  payload: Prisma.JsonValue;
}) {
  const text = formatNotificationText(job);
  if (job.channel === "EMAIL") {
    const subject = job.template === "PAYMENT_RECEIPT"
      ? "Clinic payment receipt"
      : job.template === "LEAVE_UPDATE"
        ? "Leave request update"
        : "Clinic appointment update";
    await sendSmtpEmail(job.recipient, subject, text);
    return "SMTP";
  }

  const isWhatsApp = job.channel === "WHATSAPP";
  if (!isWhatsApp && job.channel !== "SMS") {
    throw new Error("Unsupported notification channel.");
  }
  const endpoint = isWhatsApp ? process.env.WHATSAPP_API_URL : process.env.SMS_API_URL;
  const token = isWhatsApp ? process.env.WHATSAPP_API_TOKEN : process.env.SMS_API_TOKEN;
  if (!endpoint || !token) {
    throw new Error(`${job.channel} provider is not configured.`);
  }
  const url = new URL(endpoint);
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("Messaging providers must use HTTPS in production.");
  }
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(
      isWhatsApp
        ? { to: job.recipient, template: job.template, parameters: { text }, idempotencyKey: job.id }
        : { to: job.recipient, from: process.env.SMS_FROM, message: text, idempotencyKey: job.id },
    ),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${job.channel} provider returned HTTP ${response.status}.`);
  return isWhatsApp ? "WHATSAPP_HTTP" : "SMS_HTTP";
}

export function notificationRetryDelayMs(attempt: number) {
  return Math.min(6 * 60 * 60 * 1000, 60_000 * 2 ** Math.max(0, attempt - 1));
}
