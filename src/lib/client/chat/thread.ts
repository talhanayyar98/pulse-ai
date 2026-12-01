import type {
  ChatErrorCode,
  ChatMessage,
  ChatServerEvent,
  StreamingReply,
} from "@/lib/domain/chat";

/** A message the server refused: shown after the conversation with a way to send it again. */
export interface UnsentMessage {
  message: ChatMessage;
  reason: ChatErrorCode;
}

/** The conversation as this tab shows it. */
export interface ChatThread {
  /** Saved messages, oldest first. */
  messages: ChatMessage[];
  /** Sent from this tab and shown straight away, but not confirmed as saved yet. */
  pending: ChatMessage[];
  /** The last message the server refused, until it's sent again or another one is. */
  unsent: UnsentMessage | null;
  streaming: StreamingReply | null;
}

export const EMPTY_THREAD: ChatThread = {
  messages: [],
  pending: [],
  unsent: null,
  streaming: null,
};

function withMessage(messages: ChatMessage[], message: ChatMessage): ChatMessage[] {
  return messages.some((existing) => existing.id === message.id)
    ? messages
    : [...messages, message];
}

function withoutPending(pending: ChatMessage[], id: string): ChatMessage[] {
  return pending.some((message) => message.id === id)
    ? pending.filter((message) => message.id !== id)
    : pending;
}

/** Applies one event from the server. Events for another reply than the streaming one are ignored. */
export function applyServerEvent(thread: ChatThread, event: ChatServerEvent): ChatThread {
  switch (event.type) {
    case "hello": {
      const saved = new Set(event.messages.map((message) => message.id));
      return {
        messages: event.messages,
        pending: thread.pending.filter((message) => !saved.has(message.id)),
        unsent: thread.unsent,
        streaming: event.streaming,
      };
    }
    case "message":
      return {
        ...thread,
        messages: withMessage(thread.messages, event.message),
        pending: withoutPending(thread.pending, event.message.id),
        // A resend can be refused while the first attempt was still being saved.
        unsent: thread.unsent?.message.id === event.message.id ? null : thread.unsent,
      };
    case "reply.start":
      return { ...thread, streaming: { id: event.id, replyTo: event.replyTo, text: "" } };
    case "reply.delta":
      return thread.streaming?.id === event.id
        ? {
            ...thread,
            streaming: { ...thread.streaming, text: thread.streaming.text + event.text },
          }
        : thread;
    case "reply.end":
      return {
        ...thread,
        messages: withMessage(thread.messages, event.message),
        streaming: thread.streaming?.id === event.message.id ? null : thread.streaming,
      };
    case "cleared":
      return EMPTY_THREAD;
    case "error": {
      const refused = thread.pending.find((message) => message.id === event.id);
      return refused
        ? {
            ...thread,
            pending: withoutPending(thread.pending, refused.id),
            unsent: { message: refused, reason: event.code },
          }
        : thread;
    }
  }
}

/** Shows a message the person just sent, before it's confirmed; it replaces any unsent one. */
export function addPending(thread: ChatThread, message: ChatMessage): ChatThread {
  return { ...thread, pending: [...thread.pending, message], unsent: null };
}

/** Waiting on, or receiving, a reply: no new message can be sent until it ends. */
export function isReplying(thread: ChatThread): boolean {
  return thread.streaming !== null || thread.pending.length > 0;
}

/** The note under a reply that didn't finish; null for a complete one. */
export function replyNote({ status, text }: ChatMessage): string | null {
  switch (status) {
    case "complete":
      return null;
    case "stopped":
      return text === "" ? "Stopped before replying" : "Stopped";
    case "failed":
      return text === "" ? "Something went wrong. Try again." : "Cut short by an error";
    case "unavailable":
      return text === ""
        ? "The assistant is busy right now. Try again later."
        : "Cut short: the assistant stopped responding";
    case "blocked":
      return text === ""
        ? "Blocked by the AI's safety filters. Try asking another way."
        : "Cut short by the AI's safety filters";
  }
}

/** A reply that broke off, rather than finishing or being stopped. */
export function replyFailed({ status }: ChatMessage): boolean {
  return status !== "complete" && status !== "stopped";
}

export function isEmpty(thread: ChatThread): boolean {
  return (
    thread.messages.length === 0 &&
    thread.pending.length === 0 &&
    thread.unsent === null &&
    thread.streaming === null
  );
}
