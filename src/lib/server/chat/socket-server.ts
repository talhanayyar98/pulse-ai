import { type IncomingMessage, STATUS_CODES } from "node:http";
import type { Duplex } from "node:stream";
import { type RawData, WebSocket, WebSocketServer } from "ws";
import {
  CHAT_MAX_LENGTH,
  CHAT_SOCKET_PATH,
  type ChatClientEvent,
  chatClientEventSchema,
} from "@/lib/domain/chat";
import type { ChatPeer, ChatService } from "./chat-service";
import { isSameSite, type SocketUser, sessionUser } from "./socket-auth";

/**
 * The largest event the server reads: a message at the length limit even if JSON escapes
 * every character (as \u0000, 6 bytes), with room to spare. A bigger one closes the socket.
 */
const MAX_EVENT_BYTES = CHAT_MAX_LENGTH * 6 + 1024;

/** How often each socket is pinged; one that didn't answer the last ping is dropped. */
const HEARTBEAT_MS = 30_000;

/** Close code for a session that ended while its socket was open. */
const SESSION_ENDED = 4401;

export interface ChatSocketServer {
  /** Whether an upgrade request is for the chat. */
  handles(request: IncomingMessage): boolean;
  /** Checks the request is same-site and signed in, then opens the socket. */
  handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): Promise<void>;
  /** Hangs up every chat (each reconnects to the next server) and stops the service. */
  close(): Promise<void>;
}

export interface ChatSocketServerOptions {
  service: ChatService;
  /** AUTH_SECRET: session cookies are encrypted with it. */
  authSecret: string;
  heartbeatMs?: number;
}

function refuse(socket: Duplex, status: 401 | 403 | 500): void {
  socket.once("finish", () => socket.destroy());
  socket.end(
    `HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
  );
}

function parseClientEvent(data: RawData, isBinary: boolean): ChatClientEvent | null {
  if (isBinary || !Buffer.isBuffer(data)) return null;
  try {
    const result = chatClientEventSchema.safeParse(JSON.parse(data.toString("utf8")));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** The chat's WebSockets, on the web server's port at CHAT_SOCKET_PATH. */
export function createChatSocketServer({
  service,
  authSecret,
  heartbeatMs = HEARTBEAT_MS,
}: ChatSocketServerOptions): ChatSocketServer {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_EVENT_BYTES });
  const sessions = new Map<WebSocket, { user: SocketUser; alive: boolean }>();

  const heartbeat = setInterval(() => {
    const now = Date.now();
    for (const [socket, session] of sessions) {
      if (!session.alive) {
        socket.terminate();
      } else if (session.user.expiresAt !== null && session.user.expiresAt <= now) {
        socket.close(SESSION_ENDED, "Session ended");
      } else {
        session.alive = false;
        socket.ping();
      }
    }
  }, heartbeatMs);

  function accept(socket: WebSocket, user: SocketUser): void {
    const session = { user, alive: true };
    sessions.set(socket, session);
    const peer: ChatPeer = {
      send(event) {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event));
      },
    };
    // Events that arrive before the hello has gone out wait for it, in order.
    const joined = service.connect(user.id, peer);
    joined.catch((error: unknown) => {
      console.error("[chat] hello failed", error);
      socket.close(1011, "Server error");
    });

    socket.on("pong", () => {
      session.alive = true;
    });
    socket.on("message", (data, isBinary) => {
      const event = parseClientEvent(data, isBinary);
      if (!event) return peer.send({ type: "error", code: "invalid", id: null });
      void joined.then(
        () => service.handle(user.id, event, peer),
        () => undefined,
      );
    });
    socket.on("close", () => {
      sessions.delete(socket);
      void joined.then(
        (leave) => leave(),
        () => undefined,
      );
    });
    // Protocol errors (an oversized event, say) land here; ws then closes the socket.
    socket.on("error", (error) => console.warn("[chat] socket error:", error.message));
  }

  return {
    handles: (request) =>
      new URL(request.url ?? "/", "http://localhost").pathname === CHAT_SOCKET_PATH,

    async handleUpgrade(request, socket, head) {
      // A client that goes away mid-check must not take the process down with it.
      const onError = () => socket.destroy();
      socket.on("error", onError);
      if (!isSameSite(request.headers)) return refuse(socket, 403);
      const user = await sessionUser(request.headers, authSecret).catch((error: unknown) => {
        console.error("[chat] reading the session failed", error);
        return undefined;
      });
      if (user === undefined) return refuse(socket, 500);
      if (user === null) return refuse(socket, 401);
      socket.off("error", onError);
      wss.handleUpgrade(request, socket, head, (opened) => accept(opened, user));
    },

    async close() {
      clearInterval(heartbeat);
      for (const socket of sessions.keys()) socket.close(1001, "Server restarting");
      await service.close();
    },
  };
}
