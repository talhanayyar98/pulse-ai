import { setTimeout as sleep } from "node:timers/promises";
import type { ChatMessage, ChatMessageStatus } from "@/lib/domain/chat";

/** What to answer: whose chat it is, and the conversation, ending with the message to answer. */
export interface ChatRequest {
  userId: string;
  /** Oldest first. */
  conversation: readonly ChatMessage[];
}

/**
 * Writes the assistant's reply, chunk by chunk. It stops early, by throwing or returning, once
 * `signal` aborts. Throwing a ReplyError says how the reply failed; any other error saves it as
 * "failed".
 */
export type ChatResponder = (request: ChatRequest, signal: AbortSignal) => AsyncIterable<string>;

/** How a reply can fail, as it's saved. */
export type ReplyFailure = Extract<ChatMessageStatus, "failed" | "blocked" | "unavailable">;

export class ReplyError extends Error {
  readonly status: ReplyFailure;

  constructor(status: ReplyFailure, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ReplyError";
    this.status = status;
  }
}

export interface StandInTiming {
  /** Before the first chunk: long enough to see the typing dots. */
  thinkMs: number;
  /** After each chunk. */
  chunkMs: number;
}

export const STAND_IN_TIMING: StandInTiming = { thinkMs: 600, chunkMs: 45 };

/** How much of the person's message the preview note quotes back. */
const QUOTE_LIMIT = 160;

export function standInReply(text: string): string {
  const quote = text.length > QUOTE_LIMIT ? `${text.slice(0, QUOTE_LIMIT).trimEnd()}…` : text;
  return `No AI model is connected yet, so this is a preview reply from the server. Soon I'll be able to answer questions about your tasks. You said: “${quote}”`;
}

/** Word-sized chunks, each keeping the whitespace after it, the way a model streams text. */
export function chunksOf(reply: string): string[] {
  return reply.match(/\S+\s*/g) ?? [];
}

/**
 * Answers until a model is connected: it "thinks" for a moment, then streams a short note
 * quoting the person's message a word at a time, so streaming, Stop and the typing dots work
 * for real.
 */
export function standInResponder(timing: StandInTiming = STAND_IN_TIMING): ChatResponder {
  return async function* reply({ conversation }, signal) {
    const chunks = chunksOf(standInReply(conversation.at(-1)?.text ?? ""));
    await sleep(timing.thinkMs, undefined, { signal });
    for (const chunk of chunks) {
      yield chunk;
      await sleep(timing.chunkMs, undefined, { signal });
    }
  };
}
