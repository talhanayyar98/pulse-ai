import { create } from "zustand";
import { openStandIn } from "@/lib/client/chat/stand-in";
import {
  addPending,
  applyServerEvent,
  type ChatThread,
  EMPTY_THREAD,
  isReplying,
} from "@/lib/client/chat/thread";
import type { ChatTransport, OpenChatTransport } from "@/lib/client/chat/transport";
import { type ChatMessage, type ChatServerEvent, chatText } from "@/lib/domain/chat";

/** What answers the chat: the in-tab stand-in until the server side exists. */
const openTransport: OpenChatTransport = openStandIn;

/** Opened the first time the chat is, then kept for the life of the tab. */
let transport: ChatTransport | null = null;

interface ChatState extends ChatThread {
  open: boolean;
  /** Increments on every open; the panel is keyed by it (see useUi's sessions). */
  session: number;
  /** The other end has said hello, so messages can be sent. */
  connected: boolean;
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
  stop: () => void;
  clear: () => void;
}

function threadOf({ messages, pending, streaming }: ChatThread): ChatThread {
  return { messages, pending, streaming };
}

function receive(event: ChatServerEvent) {
  useChat.setState((state) => ({
    ...applyServerEvent(threadOf(state), event),
    connected: state.connected || event.type === "hello",
    unread: state.unread || (event.type === "reply.end" && !state.open),
  }));
}

export const useChat = create<ChatState>()((set, get) => ({
  ...EMPTY_THREAD,
  open: false,
  session: 0,
  connected: false,
  unread: false,
  draft: "",
  openChat: () => {
    transport ??= openTransport(receive);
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
    if (!transport || !state.connected || text === null || isReplying(state)) return false;
    const message: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text,
      status: "complete",
      replyTo: null,
      createdAt: new Date().toISOString(),
    };
    set(addPending(threadOf(state), message));
    transport.send({ type: "send", id: message.id, text });
    return true;
  },
  stop: () => transport?.send({ type: "stop" }),
  clear: () => transport?.send({ type: "clear" }),
}));
