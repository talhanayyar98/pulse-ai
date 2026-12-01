import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  chatSocketUrl,
  openChatConnection,
  type SocketListeners,
} from "@/lib/client/chat/connection";
import type { ChatServerEvent } from "@/lib/domain/chat";

interface FakeSocket {
  url: string;
  listeners: SocketListeners;
  sent: string[];
  closed: boolean;
}

const HELLO = JSON.stringify({ type: "hello", messages: [], streaming: null });

function harness({ online = true } = {}) {
  const sockets: FakeSocket[] = [];
  const events: ChatServerEvent[] = [];
  const onlineListeners = new Set<(online: boolean) => void>();
  let isOnline = online;
  let drops = 0;

  const connection = openChatConnection(
    { onEvent: (event) => events.push(event), onDrop: () => (drops += 1) },
    {
      url: "ws://pulse.test/api/chat/socket",
      createSocket: (url, listeners) => {
        const socket: FakeSocket = { url, listeners, sent: [], closed: false };
        sockets.push(socket);
        return {
          send: (data) => socket.sent.push(data),
          close: () => {
            socket.closed = true;
          },
        };
      },
      online: {
        isOnline: () => isOnline,
        subscribe: (listener) => {
          onlineListeners.add(listener);
          return () => onlineListeners.delete(listener);
        },
      },
    },
  );

  function latest(): FakeSocket {
    const socket = sockets.at(-1);
    if (!socket) throw new Error("No socket opened");
    return socket;
  }

  return {
    connection,
    sockets,
    events,
    latest,
    drops: () => drops,
    setOnline(value: boolean) {
      isOnline = value;
      for (const listener of onlineListeners) listener(value);
    },
    /** The latest socket opens and the server says hello. */
    connect() {
      latest().listeners.open();
      latest().listeners.message(HELLO);
    },
    /** How long until the next socket opens, in ms (up to a minute). */
    nextAttemptAfter(): number | null {
      const before = sockets.length;
      for (let waited = 0; waited <= 60_000; waited += 100) {
        if (sockets.length > before) return waited;
        vi.advanceTimersByTime(100);
      }
      return null;
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("openChatConnection", () => {
  it("opens a socket, sends once it's open, and passes on valid server events only", () => {
    const line = harness();
    expect(line.sockets).toHaveLength(1);
    expect(line.latest().url).toBe("ws://pulse.test/api/chat/socket");
    expect(line.connection.send({ type: "stop" })).toBe(false);

    line.latest().listeners.open();
    expect(line.connection.send({ type: "stop" })).toBe(true);
    expect(line.latest().sent).toEqual(['{"type":"stop"}']);

    line.latest().listeners.message("not json");
    line.latest().listeners.message(JSON.stringify({ type: "surprise" }));
    line.latest().listeners.message(HELLO);
    expect(line.events).toEqual([{ type: "hello", messages: [], streaming: null }]);
  });

  it("reconnects after a drop, waiting 1 s, then twice as long each time, up to 30 s", () => {
    const line = harness();
    const waits: Array<number | null> = [];
    for (let attempt = 0; attempt < 7; attempt += 1) {
      line.latest().listeners.close();
      waits.push(line.nextAttemptAfter());
    }
    expect(waits).toEqual([1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000]);
    expect(line.drops()).toBe(7);
  });

  it("starts the wait over once a server has said hello", () => {
    const line = harness();
    line.latest().listeners.close();
    line.nextAttemptAfter();
    line.latest().listeners.close();
    expect(line.nextAttemptAfter()).toBe(2_000);

    line.connect();
    line.latest().listeners.close();
    expect(line.nextAttemptAfter()).toBe(1_000);
  });

  it("offline, it hangs up and waits; back online, it connects at once", () => {
    const line = harness();
    line.connect();
    const first = line.latest();

    line.setOnline(false);
    expect(first.closed).toBe(true);
    expect(line.drops()).toBe(1);
    expect(line.connection.send({ type: "stop" })).toBe(false);
    // The socket it hung up on reports closing later: that's not another drop.
    first.listeners.close();
    expect(line.drops()).toBe(1);
    expect(line.nextAttemptAfter()).toBeNull();

    line.setOnline(true);
    expect(line.sockets).toHaveLength(2);
  });

  it("doesn't retry while offline, even after a drop", () => {
    const line = harness({ online: false });
    expect(line.sockets).toHaveLength(0);
    line.setOnline(true);
    expect(line.sockets).toHaveLength(1);
    line.setOnline(false);
    line.latest().listeners.close();
    expect(line.nextAttemptAfter()).toBeNull();
  });

  it("close hangs up for good", () => {
    const line = harness();
    line.connect();
    line.connection.close();
    expect(line.latest().closed).toBe(true);
    line.latest().listeners.close();
    expect(line.drops()).toBe(0);
    line.setOnline(false);
    line.setOnline(true);
    expect(line.nextAttemptAfter()).toBeNull();
    expect(line.sockets).toHaveLength(1);
  });
});

describe("chatSocketUrl", () => {
  it("uses the page's host, over wss on https pages", () => {
    expect(chatSocketUrl("https://pulse.example/board?task=1")).toBe(
      "wss://pulse.example/api/chat/socket",
    );
    expect(chatSocketUrl("http://localhost:3000/week")).toBe("ws://localhost:3000/api/chat/socket");
  });
});
