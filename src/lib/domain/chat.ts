import { z } from "zod";

/**
 * The assistant chat: one ongoing conversation per person, over a WebSocket at
 * CHAT_SOCKET_PATH. The browser sends ChatClientEvents and applies ChatServerEvents; both ends
 * check every event they receive against these schemas.
 */

export const CHAT_SOCKET_PATH = "/api/chat/socket";

/** Longest message the composer accepts, in characters. */
export const CHAT_MAX_LENGTH = 4000;

/** The composer starts counting characters from here. */
export const CHAT_COUNTER_FROM = 3600;

export const chatRoleSchema = z.enum(["user", "assistant"]);
export type ChatRole = z.infer<typeof chatRoleSchema>;

/**
 * A reply that didn't finish keeps the text that arrived: "stopped" when the person pressed
 * Stop, "blocked" when the model's safety filters ended it, "unavailable" when the model was too
 * busy (or out of quota) to answer, and "failed" when anything else broke.
 */
export const chatMessageStatusSchema = z.enum([
  "complete",
  "stopped",
  "failed",
  "blocked",
  "unavailable",
]);
export type ChatMessageStatus = z.infer<typeof chatMessageStatusSchema>;

export const chatMessageSchema = z.object({
  id: z.uuid(),
  role: chatRoleSchema,
  text: z.string(),
  status: chatMessageStatusSchema,
  /** For a reply: the message it answers. */
  replyTo: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

/** A reply arriving chunk by chunk: its text so far. */
export const streamingReplySchema = z.object({
  id: z.uuid(),
  replyTo: z.uuid(),
  text: z.string(),
});
export type StreamingReply = z.infer<typeof streamingReplySchema>;

export const chatClientEventSchema = z.discriminatedUnion("type", [
  /** `id` is chosen by the browser, so sending the same message twice never duplicates it. */
  z.object({ type: z.literal("send"), id: z.uuid(), text: z.string().max(CHAT_MAX_LENGTH) }),
  /** Stop the reply that's streaming in. */
  z.object({ type: z.literal("stop") }),
  /** Start a new chat: forget every message. */
  z.object({ type: z.literal("clear") }),
]);
export type ChatClientEvent = z.infer<typeof chatClientEventSchema>;

/**
 * Why the server refused an event:
 * - rate_limited: too many messages in the last minute;
 * - busy: a reply is still on its way (one at a time);
 * - invalid: the event doesn't match the schema;
 * - server: something broke on the server.
 */
export const chatErrorCodeSchema = z.enum(["rate_limited", "busy", "invalid", "server"]);
export type ChatErrorCode = z.infer<typeof chatErrorCodeSchema>;

export const chatServerEventSchema = z.discriminatedUnion("type", [
  /** First event of every connection: the conversation so far, and the reply under way. */
  z.object({
    type: z.literal("hello"),
    messages: z.array(chatMessageSchema),
    streaming: streamingReplySchema.nullable(),
  }),
  /** A message the person sent, now saved; every open chat of theirs gets it. */
  z.object({ type: z.literal("message"), message: chatMessageSchema }),
  /** A reply has started; its text follows in deltas. */
  z.object({ type: z.literal("reply.start"), id: z.uuid(), replyTo: z.uuid() }),
  z.object({ type: z.literal("reply.delta"), id: z.uuid(), text: z.string() }),
  /** The finished (or stopped, or failed) reply, as saved. */
  z.object({ type: z.literal("reply.end"), message: chatMessageSchema }),
  z.object({ type: z.literal("cleared") }),
  /** An event was refused; `id` names the message when it was a send. */
  z.object({ type: z.literal("error"), code: chatErrorCodeSchema, id: z.uuid().nullable() }),
]);
export type ChatServerEvent = z.infer<typeof chatServerEventSchema>;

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
