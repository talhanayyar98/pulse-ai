import { describe, expect, it } from "vitest";
import {
  ALL_DAY_PRESETS,
  byLeadTime,
  describeOffset,
  formatReminderTime,
  shortOffset,
  TIMED_PRESETS,
} from "@/lib/reminder-label";

describe("reminder labels", () => {
  it("says how long before, in words", () => {
    expect(describeOffset({ amount: 0, unit: "minutes" }, false)).toBe("At the deadline");
    expect(describeOffset({ amount: 0, unit: "minutes" }, true)).toBe("On the day");
    expect(describeOffset({ amount: 1, unit: "hours" }, false)).toBe("1 hour before");
    expect(describeOffset({ amount: 15, unit: "minutes" }, false)).toBe("15 minutes before");
    expect(describeOffset({ amount: 2, unit: "weeks" }, true)).toBe("2 weeks before");
  });

  it("fits each toggle in a few characters", () => {
    expect(TIMED_PRESETS.map((preset) => shortOffset(preset, false))).toEqual([
      "Due time",
      "5 min",
      "15 min",
      "30 min",
      "1 hr",
      "2 hr",
      "1 day",
      "2 days",
      "1 wk",
    ]);
    expect(ALL_DAY_PRESETS.map((preset) => shortOffset(preset, true))[0]).toBe("On the day");
  });

  it("orders offsets nearest the deadline first", () => {
    const shuffled = [...TIMED_PRESETS].reverse();
    expect(shuffled.sort(byLeadTime)).toEqual(TIMED_PRESETS);
  });

  it("writes a reminder's moment with a 12-hour clock", () => {
    expect(formatReminderTime(new Date(2026, 11, 7, 8, 15))).toBe("Mon 7 Dec, 8:15 AM");
    expect(formatReminderTime(new Date(2026, 11, 7, 20, 0))).toBe("Mon 7 Dec, 8:00 PM");
  });
});
