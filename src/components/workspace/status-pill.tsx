"use client";

import { Chip } from "@heroui/react";

export type PillTone = "success" | "info" | "warning" | "danger" | "neutral";

const statusToneMap: Record<string, PillTone> = {
  COMPLETED: "success",
  PAID: "success",
  ACTIVE: "success",
  APPROVED: "success",
  FINALIZED: "success",
  PRESENT: "success",
  CHECKED_IN: "info",
  IN_CONSULTATION: "info",
  CONFIRMED: "info",
  TRIAL: "info",
  BOOKED: "neutral",
  DRAFT: "warning",
  PENDING: "warning",
  PARTIALLY_PAID: "warning",
  ISSUED: "warning",
  PAST_DUE: "danger",
  CANCELLED: "danger",
  NO_SHOW: "danger",
  REJECTED: "danger",
  REFUNDED: "danger",
  FAILED: "danger",
  EXPIRED: "danger",
  INACTIVE: "neutral",
  NONE: "neutral",
  OWNER: "info",
  ORG_ADMIN: "info",
  BRANCH_MANAGER: "neutral",
  DOCTOR: "success",
  RECEPTIONIST: "neutral",
  ACCOUNTANT: "neutral",
};

const heroColorMap: Record<PillTone, "success" | "accent" | "warning" | "danger" | "default"> = {
  success: "success",
  info: "accent",
  warning: "warning",
  danger: "danger",
  neutral: "default",
};

export function statusTone(status: string): PillTone {
  return statusToneMap[status.toUpperCase()] ?? "neutral";
}

export function formatStatusLabel(status: string) {
  return status
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function StatusPill({
  status,
  label,
  tone,
}: {
  status: string;
  label?: string;
  tone?: PillTone;
}) {
  const resolvedTone = tone ?? statusTone(status);
  return (
    <Chip
      size="sm"
      variant="soft"
      color={heroColorMap[resolvedTone]}
      className={`status-pill status-${resolvedTone}`}
    >
      <span className="status-dot" aria-hidden="true" />
      <Chip.Label>{label ?? formatStatusLabel(status)}</Chip.Label>
    </Chip>
  );
}
