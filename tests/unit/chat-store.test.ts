import { describe, expect, it, vi } from "vitest";
import type { ChatTransportHandlers } from "@/lib/client/chat/transport";
import type { ChatClientEvent, ChatMessage, ChatServerEvent } from "@/lib/domain/chat";

/** Plays the line to the server: records what the store sends, and delivers server events. */
function fakeLine() {
  const line = {
    handlers: null as ChatTransportHandlers | null,
    opened: 0,
    up: true,
    sent: [] as ChatClientEvent[],
    emit(event: ChatServerEvent) {
      line.handlers?.onEvent(event);
    },
    drop() {
      line.up = false;
      line.handlers?.onDrop();
    },
  };
  return line;
}

/** A fresh store, and so a fresh line, per test. */
async function loadChat() {
  vi.resetModules();
  const line = fakeLine();
  vi.doMock("@/lib/client/chat/connection", () => ({
    openBrowserChat: (handlers: ChatTransportHandlers) => {
      line.handlers = handlers;
      line.opened += 1;
      return {
        send: (event: ChatClientEvent) => {
          if (!line.up) return false;
          line.sent.push(event);
          return true;
        },
        close: () => undefined,
      };
    },
  }));
  const { useChat } = await import("@/lib/stores/chat");
  return { useChat, line };
}

async function connectedChat() {
  const chat = await loadChat();
  chat.useChat.getState().openChat();
  chat.line.emit({ type: "hello", messages: [], streaming: null });
  return chat;
}

function saved(id: string, text: string, role: ChatMessage["role"] = "user"): ChatMessage {
  return {
    id,
    role,
    text,
    status: "complete",
    replyTo: role === "user" ? null : "u1",
    createdAt: "2026-12-01T09:00:00.000Z",
  };
}

describe("useChat", () => {
  it("connects the first time it opens, and only then", async () => {
    const { useChat, line } = await loadChat();
    expect(useChat.getState().send("Hi")).toBe(false);

    useChat.getState().openChat();
    expect(useChat.getState()).toMatchObject({ open: true, session: 1, link: "connecting" });
    // Not before the server's hello.
    expect(useChat.getState().send("Hi")).toBe(false);
    line.emit({ type: "hello", messages: [saved("old", "From before")], streaming: null });
    expect(useChat.getState()).toMatchObject({ link: "connected", messages: [{ id: "old" }] });

    useChat.getState().toggleChat();
    useChat.getState().toggleChat();
    expect(useChat.getState()).toMatchObject({ open: true, session: 2, link: "connected" });
    expect(line.opened).toBe(1);
  });

  it("shows a sent message at once, then the server's confirmation and reply", async () => {
    const { useChat, line } = await connectedChat();
    expect(useChat.getState().send("  Plan my day  ")).toBe(true);
    const [sent] = line.sent;
    expect(sent).toMatchObject({ type: "send", text: "Plan my day" });
    const id = sent?.type === "send" ? sent.id : "";
    expect(useChat.getState().pending).toMatchObject([{ id, text: "Plan my day" }]);
    // One reply at a time.
    expect(useChat.getState().send("And tomorrow?")).toBe(false);

    line.emit({ type: "message", message: saved(id, "Plan my day") });
    line.emit({ type: "reply.start", id: "a1", replyTo: id });
    line.emit({ type: "reply.delta", id: "a1", text: "Sure" });
    expect(useChat.getState()).toMatchObject({ pending: [], streaming: { text: "Sure" } });
    line.emit({ type: "reply.end", message: saved("a1", "Sure", "assistant") });
    expect(useChat.getState().messages.map(({ role }) => role)).toEqual(["user", "assistant"]);
    expect(useChat.getState().send("And tomorrow?")).toBe(true);
  });

  it("refuses blank messages", async () => {
    const { useChat, line } = await connectedChat();
    expect(useChat.getState().send(" \n ")).toBe(false);
    expect(line.sent).toEqual([]);
  });

  it("reconnects: it says so, then resends what the server never saved", async () => {
    const { useChat, line } = await connectedChat();
    useChat.getState().send("Hi");
    line.drop();
    expect(useChat.getState().link).toBe("reconnecting");
    expect(useChat.getState().send("More")).toBe(false);

    line.up = true;
    line.emit({ type: "hello", messages: [], streaming: null });
    expect(useChat.getState().link).toBe("connected");
    expect(line.sent).toHaveLength(2);
    expect(line.sent[1]).toEqual(line.sent[0]);
  });

  it("doesn't resend what the hello shows was saved", async () => {
    const { useChat, line } = await connectedChat();
    useChat.getState().send("Hi");
    const [sent] = line.sent;
    line.drop();
    line.up = true;
    const id = sent?.type === "send" ? sent.id : "";
    line.emit({ type: "hello", messages: [saved(id, "Hi")], streaming: null });
    expect(line.sent).toHaveLength(1);
    expect(useChat.getState().pending).toEqual([]);
  });

  it("a refused message can be sent again, as the same message", async () => {
    const { useChat, line } = await connectedChat();
    useChat.getState().send("Hi");
    const [sent] = line.sent;
    const id = sent?.type === "send" ? sent.id : "";
    line.emit({ type: "error", code: "rate_limited", id });
    expect(useChat.getState().unsent).toMatchObject({ message: { id }, reason: "rate_limited" });

    expect(useChat.getState().retry()).toBe(true);
    expect(line.sent[1]).toEqual(sent);
    expect(useChat.getState()).toMatchObject({ unsent: null, pending: [{ id }] });
    expect(useChat.getState().retry()).toBe(false);
  });

  it("stop and New chat go to the server", async () => {
    const { useChat, line } = await connectedChat();
    useChat.getState().stop();
    useChat.getState().clear();
    expect(line.sent).toEqual([{ type: "stop" }, { type: "clear" }]);
  });

  it("marks a reply that finishes while the chat is closed as unread, until it reopens", async () => {
    const { useChat, line } = await connectedChat();
    useChat.getState().closeChat();
    line.emit({ type: "reply.end", message: saved("a1", "Done", "assistant") });
    expect(useChat.getState().unread).toBe(true);
    useChat.getState().openChat();
    expect(useChat.getState().unread).toBe(false);
  });

  it("keeps the draft while the chat is closed", async () => {
    const { useChat } = await loadChat();
    useChat.getState().openChat();
    useChat.getState().setDraft("half a thought");
    useChat.getState().closeChat();
    useChat.getState().openChat();
    expect(useChat.getState().draft).toBe("half a thought");
  });
});
