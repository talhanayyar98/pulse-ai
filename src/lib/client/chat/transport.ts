import type { ChatClientEvent, ChatServerEvent } from "@/lib/domain/chat";

/** The chat's line to whatever answers it. Events arrive through the listener it was opened with. */
export interface ChatTransport {
  send(event: ChatClientEvent): void;
  close(): void;
}

export type OpenChatTransport = (onEvent: (event: ChatServerEvent) => void) => ChatTransport;
