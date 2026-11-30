import { describe, expect, it } from "vitest";
import { clamp } from "@/lib/clamp";

describe("clamp", () => {
  it("keeps a value inside the range", () => {
    expect(clamp(5, 0, 10)).toBe(5);
  });

  it("raises a value below the range to its start", () => {
    expect(clamp(-3, 0, 10)).toBe(0);
  });

  it("lowers a value above the range to its end", () => {
    expect(clamp(12, 0, 10)).toBe(10);
  });
});
