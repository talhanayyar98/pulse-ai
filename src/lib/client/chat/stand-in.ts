import { type ChatMessage, type ChatServerEvent, chatText } from "@/lib/domain/chat";
import type { ChatTransport } from "./transport";

/**
 * Answers the chat inside the tab until the real assistant is connected: it confirms each
 * message, "thinks" for a moment, then streams a short preview note back a word at a time,
 * exactly as the server will, so typing dots, streaming, Stop and New chat all work now.
 */

export interface StandInTiming {
  /** Before the first chunk: long enough to see the typing dots. */
  thinkMs: number;
  /** Between chunks. */
  chunkMs: number;
}

export const STAND_IN_TIMING: StandInTiming = { thinkMs: 600, chunkMs: 45 };

/** How much of the person's message the preview note quotes back. */
const QUOTE_LIMIT = 160;

export function standInReply(text: string): string {
  const quote = text.length > QUOTE_LIMIT ? `${text.slice(0, QUOTE_LIMIT).trimEnd()}…` : text;
  return `No assistant is connected yet, so this is a preview reply. Soon I'll be able to answer questions about your tasks. You said: “${quote}”`;
}

/** Word-sized chunks, each keeping the whitespace after it, the way a model streams text. */
export function chunksOf(reply: string): string[] {
  return reply.match(/\S+\s*/g) ?? [];
}

interface Reply {
  id: string;
  replyTo: string;
  text: string;
  createdAt: string;
}

export function openStandIn(
  onEvent: (event: ChatServerEvent) => void,
  timing: StandInTiming = STAND_IN_TIMING,
): ChatTransport {
  let reply: Reply | null = null;
  let replyTimer: ReturnType<typeof setTimeout> | undefined;
  // Like a connection, it says hello on its own turn, never inside the caller's.
  const helloTimer = setTimeout(() => onEvent({ type: "hello", messages: [] }), 0);

  function cancelReply() {
    clearTimeout(replyTimer);
    reply = null;
  }

  function streamFrom(chunks: string[], index: number) {
    if (!reply) return;
    const chunk = chunks[index];
    if (chunk === undefined) {
      endReply("complete");
      return;
    }
    reply.text += chunk;
    onEvent({ type: "reply.delta", id: reply.id, text: chunk });
    replyTimer = setTimeout(() => streamFrom(chunks, index + 1), timing.chunkMs);
  }

  function endReply(status: ChatMessage["status"]) {
    if (!reply) return;
    const { id, replyTo, text, createdAt } = reply;
    cancelReply();
    onEvent({
      type: "reply.end",
      message: { id, role: "assistant", text, status, replyTo, createdAt },
    });
  }

  function startReply(to: ChatMessage) {
    const started: Reply = {
      id: crypto.randomUUID(),
      replyTo: to.id,
      text: "",
      createdAt: new Date().toISOString(),
    };
    reply = started;
    onEvent({ type: "reply.start", id: started.id, replyTo: to.id });
    const chunks = chunksOf(standInReply(to.text));
    replyTimer = setTimeout(() => streamFrom(chunks, 0), timing.thinkMs);
  }

  return {
    send(event) {
      switch (event.type) {
        case "send": {
          const text = chatText(event.text);
          // One reply at a time, like the server.
          if (reply || text === null) return;
          const message: ChatMessage = {
            id: event.id,
            role: "user",
            text,
            status: "complete",
            replyTo: null,
            createdAt: new Date().toISOString(),
          };
          onEvent({ type: "message", message });
          startReply(message);
          return;
        }
        case "stop":
          endReply("stopped");
          return;
        case "clear":
          cancelReply();
          onEvent({ type: "cleared" });
          return;
      }
    },
    close() {
      clearTimeout(helloTimer);
      cancelReply();
    },
  };
}
