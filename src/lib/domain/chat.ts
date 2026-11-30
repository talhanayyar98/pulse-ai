/**
 * The assistant chat: one ongoing conversation per person. The browser sends ChatClientEvents
 * and applies ChatServerEvents; whatever answers (the in-tab stand-in for now, the server
 * later) speaks exactly these events.
 */

/** Longest message the composer accepts, in characters. */
export const CHAT_MAX_LENGTH = 4000;

/** The composer starts counting characters from here. */
export const CHAT_COUNTER_FROM = 3600;

export type ChatRole = "user" | "assistant";

/** "stopped": the person pressed Stop before the reply finished; its text is what arrived. */
export type ChatMessageStatus = "complete" | "stopped";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  status: ChatMessageStatus;
  /** For a reply: the message it answers. */
  replyTo: string | null;
  /** ISO 8601. */
  createdAt: string;
}

export type ChatClientEvent =
  /** `id` is chosen by the browser, so sending the same message twice never duplicates it. */
  | { type: "send"; id: string; text: string }
  /** Stop the reply that's streaming in. */
  | { type: "stop" }
  /** Start a new chat: forget every message. */
  | { type: "clear" };

export type ChatServerEvent =
  /** First event of every connection, with the conversation so far. */
  | { type: "hello"; messages: ChatMessage[] }
  /** A message the person sent, now saved. */
  | { type: "message"; message: ChatMessage }
  /** A reply has started; its text follows in deltas. */
  | { type: "reply.start"; id: string; replyTo: string }
  | { type: "reply.delta"; id: string; text: string }
  /** The finished (or stopped) reply, as saved. */
  | { type: "reply.end"; message: ChatMessage }
  | { type: "cleared" };

/** The text to send, trimmed; null when there's nothing to send or it's over the limit. */
export function chatText(draft: string): string | null {
  const text = draft.trim();
  return text.length > 0 && text.length <= CHAT_MAX_LENGTH ? text : null;
}

/** A message the person wrote, as it's shown and saved. */
export function userMessage(id: string, text: string, createdAt = new Date()): ChatMessage {
  return {
    id,
    role: "user",
    text,
    status: "complete",
    replyTo: null,
    createdAt: createdAt.toISOString(),
  };
}
