import { localClinicTimeToIso } from "../../lib/branch-time";

export type TimeWindow = { startsAt: string; endsAt: string };
export type BusyRange = { startsAt: Date; endsAt: Date };

function parseHm(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatHm(totalMinutes: number) {
  const h = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const m = String(totalMinutes % 60).padStart(2, "0");
  return `${h}:${m}`;
}

export function computeAvailableSlots(input: {
  date: string; // YYYY-MM-DD in branch timezone
  timezone: string;
  windows: TimeWindow[];
  busy: BusyRange[];
  slotMinutes?: number;
  now?: Date;
}) {
  const slotMinutes = input.slotMinutes ?? 30;
  const now = input.now ?? new Date();
  const slots: Array<{ startsAt: string; endsAt: string; label: string }> = [];

  for (const window of input.windows) {
    const startMin = parseHm(window.startsAt);
    const endMin = parseHm(window.endsAt);
    for (let cursor = startMin; cursor + slotMinutes <= endMin; cursor += slotMinutes) {
      const startLabel = formatHm(cursor);
      const endLabel = formatHm(cursor + slotMinutes);
      const slotStart = new Date(localClinicTimeToIso(input.date, startLabel, input.timezone));
      const slotEnd = new Date(localClinicTimeToIso(input.date, endLabel, input.timezone));
      if (slotStart <= now) continue;
      const overlaps = input.busy.some(
        (range) => range.startsAt < slotEnd && range.endsAt > slotStart,
      );
      if (!overlaps) {
        slots.push({
          startsAt: slotStart.toISOString(),
          endsAt: slotEnd.toISOString(),
          label: `${startLabel} – ${endLabel}`,
        });
      }
    }
  }
  return slots;
}
