import { describe, expect, it } from "vitest";
import { toggle } from "@/lib/toggle";

describe("toggle", () => {
  it("adds a missing value at the end", () => {
    expect(toggle([3, 1], 2)).toEqual([3, 1, 2]);
  });

  it("removes a value that's there", () => {
    expect(toggle([3, 1, 2], 1)).toEqual([3, 2]);
  });

  it("matches with the given comparison", () => {
    const sameLabel = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
    expect(toggle(["Work", "home"], "work", sameLabel)).toEqual(["home"]);
  });

  it("leaves the input untouched", () => {
    const values = [1, 2];
    toggle(values, 3);
    toggle(values, 1);
    expect(values).toEqual([1, 2]);
  });
});
