import { randomUUID } from "node:crypto";
import {
  type ChatClientEvent,
  type ChatErrorCode,
  type ChatMessage,
  type ChatMessageStatus,
  type ChatServerEvent,
  type StreamingReply,
  chatText,
  userMessage,
} from "@/lib/domain/chat";
import { MINUTE_MS } from "@/lib/domain/duration";
import { clearMessages, recentMessages, saveReply, saveUserMessage } from "./messages";
import { RateLimiter } from "../rate-limit";
import { type ChatResponder, ReplyError, type ReplyFailure } from "./responder";

/** One open chat, such as a browser tab's socket. */
export interface ChatPeer {
  send(event: ChatServerEvent): void;
}

/** Messages one person may send in any minute. */
export const MESSAGES_PER_MINUTE = 20;

export interface ChatServiceOptions {
  responder: ChatResponder;
  perMinute?: number;
  now?: () => Date;
}

export interface ChatService {
  /** Says hello to a newly opened chat and keeps it posted from then on; returns how to let it go. */
  connect(userId: string, peer: ChatPeer): Promise<() => void>;
  /** Handles one event from `peer`. Resolves once it's dealt with, a reply included. */
  handle(userId: string, event: ChatClientEvent, peer: ChatPeer): Promise<void>;
  /** Cuts every reply under way short (saved as failed) and waits for them. */
  close(): Promise<void>;
}

/** Why a turn was cut short (its AbortSignal's reason). */
const STOPPED = "stopped";
const CLEARED = "cleared";
const CLOSING = "closing";

/** What the service does for one person at a time: answering a message, or clearing the chat. */
interface Turn {
  controller: AbortController;
  /** The reply streaming in, once the message it answers is saved. */
  reply: StreamingReply | null;
  /** Never rejects. */
  done: Promise<void>;
}

/** How many times hello reads the history again when it changed while being read. */
const HELLO_READS = 3;

/**
 * How a responder's error leaves the reply. A busy or blocked model is logged as a warning:
 * nothing here broke.
 */
function failureOf(error: unknown): ReplyFailure {
  if (error instanceof ReplyError && error.status !== "failed") {
    console.warn(`[chat] reply ${error.status}: ${error.message}`);
    return error.status;
  }
  console.error("[chat] reply failed", error);
  return "failed";
}

/**
 * The chat on the server: one conversation per person, saved in `chat_messages`. Each person
 * gets one turn at a time (a reply, or New chat) and a few messages a minute. Everything a
 * person's chats need to show is sent to all of them, so other tabs and devices follow live.
 * State is in memory: one web process.
 */
export function createChatService({
  responder,
  perMinute = MESSAGES_PER_MINUTE,
  now = () => new Date(),
}: ChatServiceOptions): ChatService {
  const peers = new Map<string, Set<ChatPeer>>();
  const turns = new Map<string, Turn>();
  /** Per person: how many saved changes (messages, replies, clears) have been announced. */
  const changes = new Map<string, number>();
  const limiter = new RateLimiter(perMinute, MINUTE_MS);

  function broadcast(userId: string, event: ChatServerEvent) {
    for (const peer of peers.get(userId) ?? []) peer.send(event);
  }

  /** Tells the person's chats about something just saved (see connect). */
  function announce(userId: string, event: ChatServerEvent) {
    changes.set(userId, (changes.get(userId) ?? 0) + 1);
    broadcast(userId, event);
  }

  /** Runs `work` as the person's turn, in place of any turn under way. */
  function startTurn(userId: string, work: (turn: Turn) => Promise<void>): Promise<void> {
    const turn: Turn = { controller: new AbortController(), reply: null, done: Promise.resolve() };
    turns.set(userId, turn);
    turn.done = work(turn)
      .catch((error: unknown) => console.error("[chat] turn failed", error))
      .finally(() => {
        if (turns.get(userId) === turn) turns.delete(userId);
      });
    return turn.done;
  }

  async function streamReply(userId: string, turn: Turn, to: ChatMessage): Promise<void> {
    const { signal } = turn.controller;
    const streaming: StreamingReply = { id: randomUUID(), replyTo: to.id, text: "" };
    // Strictly after the message it answers, so the history always lists them in order.
    const createdAt = new Date(Math.max(now().getTime(), Date.parse(to.createdAt) + 1));
    turn.reply = streaming;
    broadcast(userId, { type: "reply.start", id: streaming.id, replyTo: to.id });

    let failure: ReplyFailure | null = null;
    try {
      const conversation = await recentMessages(userId);
      for await (const chunk of responder({ userId, conversation }, signal)) {
        if (signal.aborted) break;
        streaming.text += chunk;
        broadcast(userId, { type: "reply.delta", id: streaming.id, text: chunk });
      }
    } catch (error) {
      if (!signal.aborted) failure = failureOf(error);
    }
    // New chat: the conversation is gone, and its chats are told so.
    if (signal.reason === CLEARED) return;

    let status: ChatMessageStatus = "complete";
    if (failure) status = failure;
    else if (signal.reason === CLOSING) status = "failed";
    else if (signal.aborted) status = "stopped";
    const message: ChatMessage = {
      ...streaming,
      role: "assistant",
      status,
      createdAt: createdAt.toISOString(),
    };
    try {
      await saveReply(userId, message);
    } catch (error) {
      console.error("[chat] saving a reply failed", error);
    }
    turn.reply = null;
    announce(userId, { type: "reply.end", message });
  }

  // Synchronous up to startTurn, so two sends can never both find the person free.
  async function send(userId: string, id: string, draft: string, peer: ChatPeer): Promise<void> {
    const refuse = (code: ChatErrorCode) => peer.send({ type: "error", code, id });
    const text = chatText(draft);
    if (text === null) return refuse("invalid");
    if (turns.has(userId)) return refuse("busy");
    if (!limiter.take(userId, now().getTime())) return refuse("rate_limited");

    await startTurn(userId, async (turn) => {
      let saved;
      try {
        saved = await saveUserMessage(userId, userMessage(id, text, now()));
      } catch (error) {
        refuse("server");
        throw error;
      }
      if (!saved) return refuse("invalid");
      if (!saved.created) {
        // Sent again after a dropped line: it was saved, and answered, the first time.
        return peer.send({ type: "message", message: saved.message });
      }
      announce(userId, { type: "message", message: saved.message });
      await streamReply(userId, turn, saved.message);
    });
  }

  function clear(userId: string, peer: ChatPeer): Promise<void> {
    const previous = turns.get(userId);
    previous?.controller.abort(CLEARED);
    return startTurn(userId, async () => {
      await previous?.done;
      try {
        await clearMessages(userId);
      } catch (error) {
        peer.send({ type: "error", code: "server", id: null });
        throw error;
      }
      announce(userId, { type: "cleared" });
    });
  }

  return {
    async connect(userId, peer) {
      // A change announced while the history is being read may be missing from it, and this
      // chat isn't listening yet: read again.
      let messages: ChatMessage[] = [];
      for (let read = 0; read < HELLO_READS; read += 1) {
        const seen = changes.get(userId) ?? 0;
        messages = await recentMessages(userId);
        if ((changes.get(userId) ?? 0) === seen) break;
      }
      // Synchronous from here: nothing can be announced between the hello and joining.
      const reply = turns.get(userId)?.reply;
      const streaming =
        reply && !messages.some((message) => message.id === reply.id) ? { ...reply } : null;
      peer.send({ type: "hello", messages, streaming });
      const own = peers.get(userId) ?? new Set<ChatPeer>();
      own.add(peer);
      peers.set(userId, own);
      return () => {
        own.delete(peer);
        if (own.size === 0 && peers.get(userId) === own) peers.delete(userId);
      };
    },
    handle(userId, event, peer) {
      switch (event.type) {
        case "send":
          return send(userId, event.id, event.text, peer);
        case "stop":
          turns.get(userId)?.controller.abort(STOPPED);
          return Promise.resolve();
        case "clear":
          return clear(userId, peer);
      }
    },
    async close() {
      const active = [...turns.values()];
      for (const turn of active) turn.controller.abort(CLOSING);
      await Promise.all(active.map((turn) => turn.done));
    },
  };
}
