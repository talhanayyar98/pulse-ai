import type { ChatClientEvent, ChatServerEvent } from "@/lib/domain/chat";

export interface ChatTransportHandlers {
  /** An event from the server, already checked against its schema. */
  onEvent(event: ChatServerEvent): void;
  /** The line went down. It reconnects on its own, and the server says hello again. */
  onDrop(): void;
}

/** The chat's line to the server. */
export interface ChatTransport {
  /** False when the line is down: nothing was sent. */
  send(event: ChatClientEvent): boolean;
  /** Hangs up for good. */
  close(): void;
}

export type OpenChatTransport = (handlers: ChatTransportHandlers) => ChatTransport;
