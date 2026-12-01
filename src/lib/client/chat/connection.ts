import { onlineManager } from "@tanstack/react-query";
import { CHAT_SOCKET_PATH, type ChatServerEvent, chatServerEventSchema } from "@/lib/domain/chat";
import type { ChatTransport, ChatTransportHandlers, OpenChatTransport } from "./transport";

/** Waits between reconnects: 1 s, doubling up to 30 s, the same as the sync engine. */
const RETRY_FIRST_MS = 1_000;
const RETRY_MAX_MS = 30_000;

export interface SocketListeners {
  open(): void;
  message(data: string): void;
  close(): void;
}

/** The part of a WebSocket the connection uses, so tests can stand in for it. */
export interface ChatSocket {
  send(data: string): void;
  close(): void;
}

export type CreateSocket = (url: string, listeners: SocketListeners) => ChatSocket;

export interface OnlineSource {
  isOnline(): boolean;
  subscribe(listener: (online: boolean) => void): () => void;
}

export interface ChatConnectionOptions {
  url: string;
  createSocket: CreateSocket;
  online: OnlineSource;
}

/** The chat socket's address on the page's own host: wss: on https pages. */
export function chatSocketUrl(pageUrl: string): string {
  const url = new URL(CHAT_SOCKET_PATH, pageUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}

function parseServerEvent(data: string): ChatServerEvent | null {
  try {
    const result = chatServerEventSchema.safeParse(JSON.parse(data));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/**
 * Keeps one socket open to the chat server. When it drops, it reconnects after a growing
 * wait; offline it waits for the connection to come back instead, then tries at once. The
 * wait starts over once a server has said hello.
 */
export function openChatConnection(
  handlers: ChatTransportHandlers,
  { url, createSocket, online }: ChatConnectionOptions,
): ChatTransport {
  let socket: ChatSocket | null = null;
  let isOpen = false;
  let failures = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  function connect() {
    clearTimeout(retryTimer);
    retryTimer = undefined;
    if (closed || socket || !online.isOnline()) return;
    // Every listener checks it still belongs to the current socket: a replaced one is ignored.
    const created = createSocket(url, {
      open() {
        if (socket === created) isOpen = true;
      },
      message(data) {
        if (socket !== created) return;
        const event = parseServerEvent(data);
        if (!event) return;
        if (event.type === "hello") failures = 0;
        handlers.onEvent(event);
      },
      close() {
        if (socket !== created) return;
        drop();
        retryLater();
      },
    });
    socket = created;
  }

  function drop() {
    socket = null;
    isOpen = false;
    handlers.onDrop();
  }

  function retryLater() {
    if (closed || !online.isOnline()) return;
    failures += 1;
    retryTimer = setTimeout(connect, Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** (failures - 1)));
  }

  const unsubscribe = online.subscribe((isOnline) => {
    if (isOnline) {
      failures = 0;
      connect();
      return;
    }
    // A socket can look open long after the network went: hang up and wait for it to return.
    clearTimeout(retryTimer);
    retryTimer = undefined;
    const current = socket;
    if (current) {
      drop();
      current.close();
    }
  });

  connect();

  return {
    send(event) {
      if (!socket || !isOpen) return false;
      socket.send(JSON.stringify(event));
      return true;
    },
    close() {
      closed = true;
      unsubscribe();
      clearTimeout(retryTimer);
      socket?.close();
      socket = null;
      isOpen = false;
    },
  };
}

const browserSocket: CreateSocket = (url, listeners) => {
  const socket = new WebSocket(url);
  socket.onopen = () => listeners.open();
  socket.onmessage = (event) => {
    if (typeof event.data === "string") listeners.message(event.data);
  };
  socket.onclose = () => listeners.close();
  return { send: (data) => socket.send(data), close: () => socket.close() };
};

/** The chat's connection in this tab: a WebSocket to the page's host, online as TanStack Query sees it. */
export const openBrowserChat: OpenChatTransport = (handlers) =>
  openChatConnection(handlers, {
    url: chatSocketUrl(window.location.href),
    createSocket: browserSocket,
    online: {
      isOnline: () => onlineManager.isOnline(),
      subscribe: (listener) => onlineManager.subscribe(listener),
    },
  });
