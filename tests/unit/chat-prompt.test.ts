import { describe, expect, it } from "vitest";
import { type ChatMessage, userMessage } from "@/lib/domain/chat";
import { promptTurns, systemPrompt } from "@/lib/server/chat/prompt";

let clock = Date.parse("2026-12-01T09:00:00.000Z");

function said(text: string): ChatMessage {
  clock += 1_000;
  return userMessage(crypto.randomUUID(), text, new Date(clock));
}

function replied(text: string, status: ChatMessage["status"] = "complete"): ChatMessage {
  return { ...said(text), role: "assistant", status, replyTo: crypto.randomUUID() };
}

describe("systemPrompt", () => {
  const now = new Date("2026-12-01T22:30:00.000Z");

  it("gives the date and time in the person's zone, and their first day of the week", () => {
    const prompt = systemPrompt({ now, timeZone: "Asia/Karachi", weekStartsOn: 1 });
    expect(prompt).toContain(
      "It is Wednesday, December 2, 2026 at 3:30 AM where the person is (Asia/Karachi).",
    );
    expect(prompt).toContain("Their weeks start on Monday.");

    const london = systemPrompt({ now, timeZone: "Europe/London", weekStartsOn: 0 });
    expect(london).toContain("Tuesday, December 1, 2026 at 10:30 PM");
    expect(london).toContain("Their weeks start on Sunday.");
  });

  it("says it can't see the person's tasks rather than make them up", () => {
    const prompt = systemPrompt({ now, timeZone: "UTC", weekStartsOn: 1 });
    expect(prompt).toContain("You can't see the person's tasks");
    expect(prompt).toContain("Never make up tasks");
  });
});

describe("promptTurns", () => {
  it("turns the conversation into the person's and the model's turns, oldest first", () => {
    const conversation = [said("Hi"), replied("Hello!"), said("Plan my day")];
    expect(promptTurns(conversation)).toEqual([
      { role: "user", text: "Hi" },
      { role: "model", text: "Hello!" },
      { role: "user", text: "Plan my day" },
    ]);
  });

  it("keeps what arrived of a stopped or failed reply, but leaves out blocked and empty ones", () => {
    const conversation = [
      said("One"),
      replied("Half of", "stopped"),
      said("Two"),
      replied("", "failed"),
      said("Three"),
      replied("Something risky", "blocked"),
      said("Four"),
    ];
    expect(promptTurns(conversation)).toEqual([
      { role: "user", text: "One" },
      { role: "model", text: "Half of" },
      { role: "user", text: "Two\n\nThree\n\nFour" },
    ]);
  });

  it("sends only the newest messages that fit, the last one always", () => {
    const conversation = [said("a"), replied("bb"), said("ccc"), replied("dddd"), said("eeeee")];
    expect(promptTurns(conversation, 12)).toEqual([
      { role: "user", text: "ccc" },
      { role: "model", text: "dddd" },
      { role: "user", text: "eeeee" },
    ]);
    expect(promptTurns(conversation, 15)).toHaveLength(5);
    expect(promptTurns([said("x".repeat(50))], 10)).toEqual([
      { role: "user", text: "x".repeat(50) },
    ]);
  });

  it("starts with the person's turn even when the budget cuts at a reply", () => {
    const conversation = [said("a".repeat(10)), replied("b".repeat(10)), said("c".repeat(10))];
    // The reply fits, the message before it doesn't: Gemini needs the person to speak first.
    expect(promptTurns(conversation, 20)).toEqual([{ role: "user", text: "c".repeat(10) }]);
  });
});
