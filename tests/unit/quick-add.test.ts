import { describe, expect, it } from "vitest";
import { parseQuickAdd, takeFinishedToken } from "@/lib/domain/quick-add";

describe("parseQuickAdd", () => {
  it("extracts labels and priority from anywhere in the text", () => {
    expect(parseQuickAdd("Pay rent #home !high")).toEqual({
      title: "Pay rent",
      labels: ["home"],
      priority: "high",
    });
    expect(parseQuickAdd("#work !urgent Ship   release notes")).toEqual({
      title: "Ship release notes",
      labels: ["work"],
      priority: "urgent",
    });
  });

  it("accepts !med as medium and lets the last priority win", () => {
    expect(parseQuickAdd("Plan !low !med").priority).toBe("medium");
  });

  it("dedupes labels case-insensitively and supports unicode", () => {
    expect(parseQuickAdd("Café #Café #café #déjà-vu").labels).toEqual(["Café", "déjà-vu"]);
  });

  it("ignores words that only look like Object properties", () => {
    expect(parseQuickAdd("Read !constructor").priority).toBeNull();
  });

  it("keeps unknown tokens and bare symbols in the title", () => {
    expect(parseQuickAdd("Wow !amazing # #")).toEqual({
      title: "Wow !amazing # #",
      labels: [],
      priority: null,
    });
  });

  it("returns an empty title when the input is only tokens", () => {
    expect(parseQuickAdd("  #home !high ").title).toBe("");
  });
});

describe("takeFinishedToken", () => {
  it("lifts a label or priority out once its word is finished with a space", () => {
    expect(takeFinishedToken("Buy oat milk #errands ")).toEqual({
      rest: "Buy oat milk ",
      token: { label: "errands" },
    });
    expect(takeFinishedToken("!high ")).toEqual({ rest: "", token: { priority: "high" } });
    expect(takeFinishedToken("Ship it !MED ")).toEqual({
      rest: "Ship it ",
      token: { priority: "medium" },
    });
  });

  it("waits while the word is still being typed", () => {
    expect(takeFinishedToken("Buy oat milk #errands")).toBeNull();
    expect(takeFinishedToken("Plan !hi")).toBeNull();
  });

  it("leaves plain words and unknown tokens in the text", () => {
    expect(takeFinishedToken("Buy oat milk ")).toBeNull();
    expect(takeFinishedToken("Wow !amazing ")).toBeNull();
    expect(takeFinishedToken("# ")).toBeNull();
    expect(takeFinishedToken(" ")).toBeNull();
  });
});
