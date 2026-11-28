import { describe, expect, it } from "vitest";
import { fromClockParts, toClockParts } from "@/lib/clock";

describe("12-hour clock parts", () => {
  it("splits a stored time into hour, minute and AM/PM", () => {
    expect(toClockParts("14:30")).toEqual({ hour: 2, minute: 30, meridiem: "PM" });
    expect(toClockParts("09:05")).toEqual({ hour: 9, minute: 5, meridiem: "AM" });
  });

  it("calls midnight 12 AM and noon 12 PM", () => {
    expect(toClockParts("00:00")).toEqual({ hour: 12, minute: 0, meridiem: "AM" });
    expect(toClockParts("12:00")).toEqual({ hour: 12, minute: 0, meridiem: "PM" });
    expect(fromClockParts({ hour: 12, minute: 0, meridiem: "AM" })).toBe("00:00");
    expect(fromClockParts({ hour: 12, minute: 45, meridiem: "PM" })).toBe("12:45");
  });

  it("round-trips every minute of the day", () => {
    for (let minutes = 0; minutes < 24 * 60; minutes += 1) {
      const value = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
      const parts = toClockParts(value);
      expect(parts && fromClockParts(parts)).toBe(value);
    }
  });

  it("rejects anything that isn't HH:mm", () => {
    expect(toClockParts("24:00")).toBeNull();
    expect(toClockParts("9:30")).toBeNull();
    expect(toClockParts("")).toBeNull();
  });
});
