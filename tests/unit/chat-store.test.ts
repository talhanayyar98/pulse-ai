import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A fresh store (and so a fresh connection) per test. */
async function loadChat() {
  vi.resetModules();
  const { useChat } = await import("@/lib/stores/chat");
  return useChat;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useChat", () => {
  it("connects the first time it opens, and only then", async () => {
    const useChat = await loadChat();
    expect(useChat.getState().send("Hi")).toBe(false);

    useChat.getState().openChat();
    expect(useChat.getState()).toMatchObject({ open: true, session: 1, connected: false });
    vi.advanceTimersByTime(0);
    expect(useChat.getState().connected).toBe(true);

    useChat.getState().toggleChat();
    useChat.getState().toggleChat();
    expect(useChat.getState()).toMatchObject({ open: true, session: 2, connected: true });
  });

  it("shows a sent message at once and streams the reply after it", async () => {
    const useChat = await loadChat();
    useChat.getState().openChat();
    vi.advanceTimersByTime(0);

    expect(useChat.getState().send("  Plan my day  ")).toBe(true);
    expect(useChat.getState().messages).toMatchObject([{ role: "user", text: "Plan my day" }]);
    expect(useChat.getState().streaming).toMatchObject({ text: "" });
    // One reply at a time.
    expect(useChat.getState().send("And tomorrow?")).toBe(false);

    vi.runAllTimers();
    const { messages, streaming, pending } = useChat.getState();
    expect(streaming).toBeNull();
    expect(pending).toEqual([]);
    expect(messages.map(({ role, status }) => [role, status])).toEqual([
      ["user", "complete"],
      ["assistant", "complete"],
    ]);
  });

  it("refuses blank messages", async () => {
    const useChat = await loadChat();
    useChat.getState().openChat();
    vi.advanceTimersByTime(0);
    expect(useChat.getState().send(" \n ")).toBe(false);
    expect(useChat.getState().messages).toEqual([]);
  });

  it("stop keeps the partial reply; clear empties the chat", async () => {
    const useChat = await loadChat();
    useChat.getState().openChat();
    vi.advanceTimersByTime(0);
    useChat.getState().send("Hi");
    vi.advanceTimersByTime(1000);
    useChat.getState().stop();
    expect(useChat.getState().messages.at(-1)).toMatchObject({ status: "stopped" });
    expect(useChat.getState().streaming).toBeNull();

    useChat.getState().clear();
    expect(useChat.getState()).toMatchObject({ messages: [], pending: [], streaming: null });
  });

  it("marks a reply that finishes while the chat is closed as unread, until it reopens", async () => {
    const useChat = await loadChat();
    useChat.getState().openChat();
    vi.advanceTimersByTime(0);
    useChat.getState().send("Hi");
    useChat.getState().closeChat();
    expect(useChat.getState().unread).toBe(false);

    vi.runAllTimers();
    expect(useChat.getState().unread).toBe(true);
    useChat.getState().openChat();
    expect(useChat.getState().unread).toBe(false);
  });

  it("keeps the draft while the chat is closed", async () => {
    const useChat = await loadChat();
    useChat.getState().openChat();
    useChat.getState().setDraft("half a thought");
    useChat.getState().closeChat();
    useChat.getState().openChat();
    expect(useChat.getState().draft).toBe("half a thought");
  });
});
