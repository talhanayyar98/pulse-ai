import type { ChatMessage, ChatServerEvent } from "@/lib/domain/chat";

/** A reply arriving chunk by chunk. */
export interface StreamingReply {
  id: string;
  replyTo: string;
  text: string;
}

/** The conversation as this tab shows it. */
export interface ChatThread {
  /** Saved messages, oldest first. */
  messages: ChatMessage[];
  /** Sent from this tab and shown straight away, but not confirmed as saved yet. */
  pending: ChatMessage[];
  streaming: StreamingReply | null;
}

export const EMPTY_THREAD: ChatThread = { messages: [], pending: [], streaming: null };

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

/** Applies one event from the other end. Events for another reply than the streaming one are ignored. */
export function applyServerEvent(thread: ChatThread, event: ChatServerEvent): ChatThread {
  switch (event.type) {
    case "hello": {
      const saved = new Set(event.messages.map((message) => message.id));
      return {
        messages: event.messages,
        pending: thread.pending.filter((message) => !saved.has(message.id)),
        streaming: null,
      };
    }
    case "message":
      return {
        ...thread,
        messages: withMessage(thread.messages, event.message),
        pending: withoutPending(thread.pending, event.message.id),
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
  }
}

/** Shows a message the person just sent, before it's confirmed. */
export function addPending(thread: ChatThread, message: ChatMessage): ChatThread {
  return { ...thread, pending: [...thread.pending, message] };
}

/** Waiting on, or receiving, a reply: no new message can be sent until it ends. */
export function isReplying(thread: ChatThread): boolean {
  return thread.streaming !== null || thread.pending.length > 0;
}

export function isEmpty(thread: ChatThread): boolean {
  return thread.messages.length === 0 && thread.pending.length === 0 && thread.streaming === null;
}
