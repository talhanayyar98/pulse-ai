import { create } from "zustand";
import { openBrowserChat } from "@/lib/client/chat/connection";
import {
  addPending,
  applyServerEvent,
  type ChatThread,
  EMPTY_THREAD,
  isReplying,
} from "@/lib/client/chat/thread";
import type { ChatTransport } from "@/lib/client/chat/transport";
import { type ChatMessage, type ChatServerEvent, chatText, userMessage } from "@/lib/domain/chat";

/**
 * Opened the first time the chat is, then kept for the life of the tab. Signing out loads a
 * new page, which hangs it up.
 */
let transport: ChatTransport | null = null;

/**
 * - connecting: on the way to the server for the first time;
 * - connected: the server said hello on the open line, so messages can be sent;
 * - reconnecting: the line dropped after being up, and is coming back.
 */
export type ChatLink = "connecting" | "connected" | "reconnecting";

interface ChatState extends ChatThread {
  open: boolean;
  /** Increments on every open; the panel is keyed by it (see useUi's sessions). */
  session: number;
  link: ChatLink;
  /** A reply finished while the panel was closed. */
  unread: boolean;
  /** What's in the composer, kept while the panel is closed. */
  draft: string;
  openChat: () => void;
  closeChat: () => void;
  toggleChat: () => void;
  setDraft: (draft: string) => void;
  /** Sends a message; false (and nothing sent) when it's empty or too long, or a reply is under way. */
  send: (draft: string) => boolean;
  /** Sends the message the server refused again, as the same message. */
  retry: () => boolean;
  stop: () => void;
  clear: () => void;
}

function threadOf({ messages, pending, unsent, streaming }: ChatThread): ChatThread {
  return { messages, pending, unsent, streaming };
}

/** If the line is down, the message stays pending and goes out again after the next hello. */
function sendMessage({ id, text }: ChatMessage) {
  transport?.send({ type: "send", id, text });
}

function receive(event: ChatServerEvent) {
  useChat.setState((state) => ({
    ...applyServerEvent(threadOf(state), event),
    link: event.type === "hello" ? "connected" : state.link,
    unread: state.unread || (event.type === "reply.end" && !state.open),
  }));
  // Sent just before the line dropped and never saved: the same id can't be saved twice.
  if (event.type === "hello") useChat.getState().pending.forEach(sendMessage);
}

function drop() {
  useChat.setState((state) => ({
    link: state.link === "connecting" ? "connecting" : "reconnecting",
  }));
}

export const useChat = create<ChatState>()((set, get) => ({
  ...EMPTY_THREAD,
  open: false,
  session: 0,
  link: "connecting",
  unread: false,
  draft: "",
  openChat: () => {
    transport ??= openBrowserChat({ onEvent: receive, onDrop: drop });
    set((state) => ({ open: true, session: state.session + 1, unread: false }));
  },
  closeChat: () => set({ open: false }),
  toggleChat: () => {
    if (get().open) get().closeChat();
    else get().openChat();
  },
  setDraft: (draft) => set({ draft }),
  send: (draft) => {
    const state = get();
    const text = chatText(draft);
    if (state.link !== "connected" || text === null || isReplying(state)) return false;
    const message = userMessage(crypto.randomUUID(), text);
    set(addPending(threadOf(state), message));
    sendMessage(message);
    return true;
  },
  retry: () => {
    const state = get();
    if (!state.unsent || state.link !== "connected" || isReplying(state)) return false;
    const { message } = state.unsent;
    set(addPending(threadOf(state), message));
    sendMessage(message);
    return true;
  },
  stop: () => {
    transport?.send({ type: "stop" });
  },
  clear: () => {
    transport?.send({ type: "clear" });
  },
}));
