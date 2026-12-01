import { describe, expect, it } from "vitest";
import { sendsOnEnter } from "@/lib/client/chat/composer";
import {
  addPending,
  applyServerEvent,
  type ChatThread,
  EMPTY_THREAD,
  isEmpty,
  isReplying,
  replyFailed,
  replyNote,
} from "@/lib/client/chat/thread";
import {
  CHAT_MAX_LENGTH,
  type ChatMessage,
  chatMessageStatusSchema,
  chatText,
} from "@/lib/domain/chat";

function message(id: string, overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id,
    role: "user",
    text: `text of ${id}`,
    status: "complete",
    replyTo: null,
    createdAt: "2026-12-01T09:00:00.000Z",
    ...overrides,
  };
}

function reply(id: string, replyTo: string, text: string, status: ChatMessage["status"]) {
  return message(id, { role: "assistant", replyTo, text, status });
}

/** One message sent and confirmed, its reply started. */
function midReply(): ChatThread {
  let thread = addPending(EMPTY_THREAD, message("u1"));
  thread = applyServerEvent(thread, { type: "message", message: message("u1") });
  return applyServerEvent(thread, { type: "reply.start", id: "a1", replyTo: "u1" });
}

describe("applyServerEvent", () => {
  it("hello brings the saved history and keeps only sends it doesn't include", () => {
    const thread = addPending(addPending(EMPTY_THREAD, message("u1")), message("u2"));
    const next = applyServerEvent(thread, {
      type: "hello",
      messages: [message("u1")],
      streaming: null,
    });
    expect(next.messages.map(({ id }) => id)).toEqual(["u1"]);
    expect(next.pending.map(({ id }) => id)).toEqual(["u2"]);
    expect(next.streaming).toBeNull();
  });

  it("hello picks up the reply under way, or drops one this tab was following", () => {
    const streaming = { id: "a1", replyTo: "u1", text: "Half" };
    const joined = applyServerEvent(EMPTY_THREAD, {
      type: "hello",
      messages: [message("u1")],
      streaming,
    });
    expect(joined.streaming).toEqual(streaming);
    // It ended while the line was down: it's in the history now.
    const back = applyServerEvent(midReply(), {
      type: "hello",
      messages: [message("u1"), reply("a1", "u1", "Done", "complete")],
      streaming: null,
    });
    expect(back.streaming).toBeNull();
    expect(back.messages.at(-1)).toMatchObject({ text: "Done" });
  });

  it("a confirmed message moves from pending to the saved list, once", () => {
    const thread = addPending(EMPTY_THREAD, message("u1"));
    const confirmed = applyServerEvent(thread, { type: "message", message: message("u1") });
    expect(confirmed.pending).toEqual([]);
    expect(confirmed.messages.map(({ id }) => id)).toEqual(["u1"]);
    const again = applyServerEvent(confirmed, { type: "message", message: message("u1") });
    expect(again.messages).toHaveLength(1);
  });

  it("a message sent from another tab is added without touching this tab's pending ones", () => {
    const thread = addPending(EMPTY_THREAD, message("mine"));
    const next = applyServerEvent(thread, { type: "message", message: message("other-tab") });
    expect(next.messages.map(({ id }) => id)).toEqual(["other-tab"]);
    expect(next.pending.map(({ id }) => id)).toEqual(["mine"]);
  });

  it("streams a reply chunk by chunk, then saves it", () => {
    let thread = midReply();
    expect(thread.streaming).toEqual({ id: "a1", replyTo: "u1", text: "" });
    thread = applyServerEvent(thread, { type: "reply.delta", id: "a1", text: "Hello " });
    thread = applyServerEvent(thread, { type: "reply.delta", id: "a1", text: "there" });
    expect(thread.streaming?.text).toBe("Hello there");

    const done = applyServerEvent(thread, {
      type: "reply.end",
      message: reply("a1", "u1", "Hello there", "complete"),
    });
    expect(done.streaming).toBeNull();
    expect(done.messages.map(({ id }) => id)).toEqual(["u1", "a1"]);
  });

  it("keeps a stopped reply with the text that arrived", () => {
    let thread = applyServerEvent(midReply(), { type: "reply.delta", id: "a1", text: "Half" });
    thread = applyServerEvent(thread, {
      type: "reply.end",
      message: reply("a1", "u1", "Half", "stopped"),
    });
    expect(thread.messages.at(-1)).toMatchObject({ text: "Half", status: "stopped" });
    expect(thread.streaming).toBeNull();
  });

  it("ignores chunks for a reply that isn't the one streaming", () => {
    const thread = midReply();
    expect(applyServerEvent(thread, { type: "reply.delta", id: "old", text: "x" })).toBe(thread);
    expect(applyServerEvent(EMPTY_THREAD, { type: "reply.delta", id: "a1", text: "x" })).toBe(
      EMPTY_THREAD,
    );
  });

  it("a message from another tab arriving mid-reply leaves the stream alone", () => {
    const thread = applyServerEvent(midReply(), { type: "reply.delta", id: "a1", text: "Hi" });
    const next = applyServerEvent(thread, { type: "message", message: message("u2") });
    expect(next.streaming).toEqual(thread.streaming);
  });

  it("cleared empties everything, the stream included", () => {
    expect(applyServerEvent(midReply(), { type: "cleared" })).toEqual(EMPTY_THREAD);
  });
});

describe("refused sends", () => {
  const refused = applyServerEvent(addPending(EMPTY_THREAD, message("u1")), {
    type: "error",
    code: "rate_limited",
    id: "u1",
  });

  it("an error for a pending send turns it into the unsent message, with why", () => {
    expect(refused.pending).toEqual([]);
    expect(refused.unsent).toEqual({ message: message("u1"), reason: "rate_limited" });
    expect(isReplying(refused)).toBe(false);
    expect(isEmpty(refused)).toBe(false);
  });

  it("an error about nothing this tab sent changes nothing", () => {
    const thread = addPending(EMPTY_THREAD, message("u1"));
    expect(applyServerEvent(thread, { type: "error", code: "invalid", id: null })).toBe(thread);
    expect(applyServerEvent(thread, { type: "error", code: "busy", id: "other" })).toBe(thread);
  });

  it("sending again, or sending another message, replaces it", () => {
    expect(addPending(refused, message("u1"))).toMatchObject({
      pending: [message("u1")],
      unsent: null,
    });
    expect(addPending(refused, message("u2")).unsent).toBeNull();
  });

  it("disappears if the first attempt turns out to have been saved", () => {
    const saved = applyServerEvent(refused, { type: "message", message: message("u1") });
    expect(saved.unsent).toBeNull();
    expect(saved.messages.map(({ id }) => id)).toEqual(["u1"]);
  });

  it("survives a reconnect, and goes with New chat", () => {
    const hello = applyServerEvent(refused, { type: "hello", messages: [], streaming: null });
    expect(hello.unsent).toEqual(refused.unsent);
    expect(applyServerEvent(refused, { type: "cleared" })).toEqual(EMPTY_THREAD);
  });
});

describe("replyNote", () => {
  it("notes replies that didn't finish, and whether anything arrived", () => {
    expect(replyNote(reply("a1", "u1", "All of it", "complete"))).toBeNull();
    expect(replyNote(reply("a1", "u1", "Half", "stopped"))).toBe("Stopped");
    expect(replyNote(reply("a1", "u1", "", "stopped"))).toBe("Stopped before replying");
    expect(replyNote(reply("a1", "u1", "Half", "failed"))).toBe("Cut short by an error");
    expect(replyNote(reply("a1", "u1", "", "failed"))).toBe("Something went wrong. Try again.");
  });

  it("says when the model was busy or its safety filters ended the reply", () => {
    expect(replyNote(reply("a1", "u1", "", "unavailable"))).toBe(
      "The assistant is busy right now. Try again later.",
    );
    expect(replyNote(reply("a1", "u1", "Half", "unavailable"))).toBe(
      "Cut short: the assistant stopped responding",
    );
    expect(replyNote(reply("a1", "u1", "", "blocked"))).toBe(
      "Blocked by the AI's safety filters. Try asking another way.",
    );
    expect(replyNote(reply("a1", "u1", "Half", "blocked"))).toBe(
      "Cut short by the AI's safety filters",
    );
  });
});

describe("replyFailed", () => {
  it("is true for replies that broke off, not finished or stopped ones", () => {
    const failed = chatMessageStatusSchema.options.filter((status) =>
      replyFailed(reply("a1", "u1", "", status)),
    );
    expect(failed).toEqual(["failed", "blocked", "unavailable"]);
  });
});

describe("isReplying / isEmpty", () => {
  it("is replying from the moment a message is sent until its reply ends", () => {
    expect(isReplying(EMPTY_THREAD)).toBe(false);
    expect(isReplying(addPending(EMPTY_THREAD, message("u1")))).toBe(true);
    const thread = midReply();
    expect(isReplying(thread)).toBe(true);
    const done = applyServerEvent(thread, {
      type: "reply.end",
      message: reply("a1", "u1", "Hi", "complete"),
    });
    expect(isReplying(done)).toBe(false);
  });

  it("is empty only with no messages, sends or stream", () => {
    expect(isEmpty(EMPTY_THREAD)).toBe(true);
    expect(isEmpty(addPending(EMPTY_THREAD, message("u1")))).toBe(false);
    expect(isEmpty(midReply())).toBe(false);
  });
});

describe("chatText", () => {
  it("trims, and refuses blank or over-long messages", () => {
    expect(chatText("  hi there \n")).toBe("hi there");
    expect(chatText(" \n\t ")).toBeNull();
    expect(chatText("a".repeat(CHAT_MAX_LENGTH))).toHaveLength(CHAT_MAX_LENGTH);
    expect(chatText("a".repeat(CHAT_MAX_LENGTH + 1))).toBeNull();
  });
});

describe("sendsOnEnter", () => {
  const key = { key: "Enter", shiftKey: false, isComposing: false, keyCode: 13 };

  it("sends on Enter, not on Shift+Enter or other keys", () => {
    expect(sendsOnEnter(key)).toBe(true);
    expect(sendsOnEnter({ ...key, shiftKey: true })).toBe(false);
    expect(sendsOnEnter({ ...key, key: "a", keyCode: 65 })).toBe(false);
  });

  it("leaves Enter to an input method that is composing text", () => {
    expect(sendsOnEnter({ ...key, isComposing: true })).toBe(false);
    // Safari: the confirming Enter arrives as keyCode 229 with isComposing false.
    expect(sendsOnEnter({ ...key, keyCode: 229 })).toBe(false);
  });
});
