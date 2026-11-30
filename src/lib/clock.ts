/** date-fns pattern for a time of day, everywhere in the app: "9:05 AM", "2:30 PM". */
export const CLOCK = "h:mm a";

export type Meridiem = "AM" | "PM";

/** A time of day on a 12-hour clock: hour 1–12, minute 0–59. */
export interface ClockParts {
  hour: number;
  minute: number;
  meridiem: Meridiem;
}

/** Two digits, as clocks show minutes: 5 → "05". */
export const twoDigits = (value: number) => String(value).padStart(2, "0");

/** "14:30" (24-hour, as stored) → 2:30 PM; null for anything that isn't "HH:mm". */
export function toClockParts(value: string): ClockParts | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  return {
    hour: hours % 12 === 0 ? 12 : hours % 12,
    minute: Number(match[2]),
    meridiem: hours < 12 ? "AM" : "PM",
  };
}

/** 2:30 PM → "14:30"; 12:00 AM is midnight ("00:00"), 12:00 PM is noon. */
export function fromClockParts({ hour, minute, meridiem }: ClockParts): string {
  return `${twoDigits((hour % 12) + (meridiem === "PM" ? 12 : 0))}:${twoDigits(minute)}`;
}
