import { describe, expect, it } from "vitest";
import {
  CHAT_MAX_LENGTH,
  chatClientEventSchema,
  chatServerEventSchema,
  userMessage,
} from "@/lib/domain/chat";

const id = "7d0f8a4e-3b1c-4e6a-9f2d-5c8b1a0e4d37";

describe("chatClientEventSchema", () => {
  it("accepts send, stop and clear", () => {
    for (const event of [
      { type: "send", id, text: "What's due?" },
      { type: "stop" },
      { type: "clear" },
    ]) {
      expect(chatClientEventSchema.safeParse(event).success).toBe(true);
    }
  });

  it("refuses unknown events, ids that aren't uuids and over-long messages", () => {
    for (const event of [
      { type: "shout" },
      { type: "send", id: "1", text: "Hi" },
      { type: "send", id, text: "a".repeat(CHAT_MAX_LENGTH + 1) },
      { type: "send", id },
    ]) {
      expect(chatClientEventSchema.safeParse(event).success).toBe(false);
    }
  });
});

describe("chatServerEventSchema", () => {
  it("accepts a hello with history and the reply under way", () => {
    const event = {
      type: "hello",
      messages: [userMessage(id, "Hi")],
      streaming: { id: crypto.randomUUID(), replyTo: id, text: "Hel" },
    };
    expect(chatServerEventSchema.parse(event)).toEqual(event);
  });

  it("accepts errors with or without the message they're about, and no unknown codes", () => {
    expect(chatServerEventSchema.safeParse({ type: "error", code: "busy", id }).success).toBe(true);
    expect(
      chatServerEventSchema.safeParse({ type: "error", code: "invalid", id: null }).success,
    ).toBe(true);
    expect(
      chatServerEventSchema.safeParse({ type: "error", code: "teapot", id: null }).success,
    ).toBe(false);
  });

  it("accepts saved replies in every state, empty ones included", () => {
    for (const status of ["complete", "stopped", "failed", "blocked", "unavailable"]) {
      const message = { ...userMessage(id, ""), role: "assistant", status, replyTo: id };
      expect(chatServerEventSchema.safeParse({ type: "reply.end", message }).success).toBe(true);
    }
  });
});
