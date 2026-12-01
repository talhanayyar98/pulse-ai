import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import mongoose from "mongoose";
import { encode } from "next-auth/jwt";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { connectDb } from "@/lib/db/connect";
import { ChatMessageModel } from "@/lib/db/models/chat-message";
import {
  CHAT_SOCKET_PATH,
  type ChatClientEvent,
  type ChatServerEvent,
  chatServerEventSchema,
} from "@/lib/domain/chat";
import { createChatService } from "@/lib/server/chat/chat-service";
import {
  type ChatResponder,
  ReplyError,
  standInReply,
  standInResponder,
} from "@/lib/server/chat/responder";
import { type ChatSocketServer, createChatSocketServer } from "@/lib/server/chat/socket-server";

const SECRET = "integration-test-secret";
const COOKIE = "authjs.session-token";
/** Quick, but slow enough to stop or clear a reply halfway. */
const TIMING = { thinkMs: 30, chunkMs: 10 };
const WAIT_MS = 5_000;

type EventOf<T extends ChatServerEvent["type"]> = Extract<ChatServerEvent, { type: T }>;

interface Client {
  events: ChatServerEvent[];
  send(event: ChatClientEvent | string): void;
  /** The next event of this type, after the last one awaited. */
  next<T extends ChatServerEvent["type"]>(type: T): Promise<EventOf<T>>;
  /** Resolves with the close code once the server hangs up. */
  closed: Promise<number>;
  close(): Promise<void>;
}

let server: Server;
let chat: ChatSocketServer;
let site = "";
const clients: Client[] = [];

async function startServer({
  perMinute,
  responder = standInResponder(TIMING),
}: { perMinute?: number; responder?: ChatResponder } = {}) {
  chat = createChatSocketServer({
    service: createChatService({ responder, perMinute }),
    authSecret: SECRET,
  });
  server = createServer((_request, response) => response.writeHead(404).end());
  server.on("upgrade", (request, socket, head) => {
    if (chat.handles(request)) void chat.handleUpgrade(request, socket, head);
    else socket.destroy();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function stopServer() {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await chat.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

async function cookieFor(userId: string, secret = SECRET): Promise<string> {
  return `${COOKIE}=${await encode({ token: { uid: userId }, secret, salt: COOKIE })}`;
}

function connect(cookie: string | null, origin = site): Promise<Client> {
  const headers: Record<string, string> = { Origin: origin };
  if (cookie) headers.Cookie = cookie;
  const socket = new WebSocket(`${site.replace("http", "ws")}${CHAT_SOCKET_PATH}`, { headers });
  const events: ChatServerEvent[] = [];
  const waiting = new Set<() => void>();
  let seen = 0;

  socket.on("message", (data) => {
    events.push(chatServerEventSchema.parse(JSON.parse(String(data))));
    for (const check of waiting) check();
  });

  const client: Client = {
    events,
    send: (event) => socket.send(typeof event === "string" ? event : JSON.stringify(event)),
    next<T extends ChatServerEvent["type"]>(type: T) {
      return new Promise<EventOf<T>>((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting.delete(check);
          reject(new Error(`No ${type} event; got ${events.map((e) => e.type).join(", ")}`));
        }, WAIT_MS);
        function check() {
          const index = events.findIndex((event, at) => at >= seen && event.type === type);
          if (index === -1) return;
          seen = index + 1;
          waiting.delete(check);
          clearTimeout(timer);
          resolve(events[index] as EventOf<T>);
        }
        waiting.add(check);
        check();
      });
    },
    closed: new Promise((resolve) => socket.once("close", (code) => resolve(code))),
    async close() {
      if (socket.readyState !== WebSocket.CLOSED) socket.close();
      await client.closed;
    },
  };

  return new Promise((resolve, reject) => {
    socket.once("open", () => {
      clients.push(client);
      resolve(client);
    });
    socket.once("error", reject);
  });
}

/** Sends a message and waits for its whole reply. */
async function ask(client: Client, text: string, id = crypto.randomUUID()) {
  client.send({ type: "send", id, text });
  const { message } = await client.next("message");
  const { message: reply } = await client.next("reply.end");
  return { message, reply };
}

function savedMessages(userId: string) {
  return ChatMessageModel.find({ userId }).sort({ createdAt: 1 }).lean();
}

/** Lets anything already on its way arrive. */
function settle(ms = 100) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

beforeAll(async () => {
  await connectDb();
  await ChatMessageModel.init();
});

beforeEach(async () => {
  await ChatMessageModel.deleteMany({});
  await startServer();
});

afterEach(async () => {
  await stopServer();
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe("chat socket", () => {
  it("refuses a socket without a session (401) or opened from another site (403)", async () => {
    await expect(connect(null)).rejects.toThrow("Unexpected server response: 401");
    const forged = await cookieFor("ada", "another-secret");
    await expect(connect(forged)).rejects.toThrow("Unexpected server response: 401");
    const cookie = await cookieFor("ada");
    await expect(connect(cookie, "https://evil.example")).rejects.toThrow(
      "Unexpected server response: 403",
    );
  });

  it("streams a reply to a sent message and saves both", async () => {
    const client = await connect(await cookieFor("ada"));
    expect(await client.next("hello")).toEqual({ type: "hello", messages: [], streaming: null });

    const id = crypto.randomUUID();
    client.send({ type: "send", id, text: "  Plan my day " });
    const { message } = await client.next("message");
    expect(message).toMatchObject({ id, role: "user", text: "Plan my day", status: "complete" });
    const start = await client.next("reply.start");
    expect(start.replyTo).toBe(id);
    const { message: reply } = await client.next("reply.end");

    const deltas = client.events.flatMap((event) =>
      event.type === "reply.delta" && event.id === start.id ? [event.text] : [],
    );
    expect(deltas.join("")).toBe(standInReply("Plan my day"));
    expect(reply).toMatchObject({
      id: start.id,
      role: "assistant",
      text: standInReply("Plan my day"),
      status: "complete",
      replyTo: id,
    });
    expect(Date.parse(reply.createdAt)).toBeGreaterThan(Date.parse(message.createdAt));

    const saved = await savedMessages("ada");
    expect(saved.map(({ _id, status }) => [_id, status])).toEqual([
      [id, "complete"],
      [start.id, "complete"],
    ]);
  });

  it("a new connection says hello with the history, oldest first", async () => {
    const first = await connect(await cookieFor("ada"));
    const one = await ask(first, "One");
    const two = await ask(first, "Two");
    await first.close();

    const again = await connect(await cookieFor("ada"));
    const hello = await again.next("hello");
    expect(hello.messages.map(({ id }) => id)).toEqual([
      one.message.id,
      one.reply.id,
      two.message.id,
      two.reply.id,
    ]);
    expect(hello.streaming).toBeNull();
  });

  it("a chat opened mid-reply picks it up where it is and follows it to the end", async () => {
    const first = await connect(await cookieFor("ada"));
    first.send({ type: "send", id: crypto.randomUUID(), text: "Plan my day" });
    const start = await first.next("reply.start");
    await first.next("reply.delta");

    const late = await connect(await cookieFor("ada"));
    const hello = await late.next("hello");
    expect(hello.streaming).toMatchObject({ id: start.id });
    const { message: reply } = await late.next("reply.end");
    const deltas = late.events.flatMap((event) =>
      event.type === "reply.delta" ? [event.text] : [],
    );
    // What it had at hello, plus what came after, is the whole reply: nothing twice or missing.
    expect((hello.streaming?.text ?? "") + deltas.join("")).toBe(reply.text);
  });

  it("Stop ends the reply with what arrived and saves it as stopped", async () => {
    const client = await connect(await cookieFor("ada"));
    client.send({ type: "send", id: crypto.randomUUID(), text: "Tell me everything" });
    await client.next("reply.delta");
    client.send({ type: "stop" });
    const { message: reply } = await client.next("reply.end");

    expect(reply.status).toBe("stopped");
    expect(reply.text.length).toBeGreaterThan(0);
    expect(standInReply("Tell me everything").startsWith(reply.text)).toBe(true);
    expect(reply.text).not.toBe(standInReply("Tell me everything"));
    const saved = await savedMessages("ada");
    expect(saved.at(-1)).toMatchObject({ _id: reply.id, status: "stopped", text: reply.text });
  });

  it("New chat clears everything, a reply under way included", async () => {
    const client = await connect(await cookieFor("ada"));
    await ask(client, "One");
    client.send({ type: "send", id: crypto.randomUUID(), text: "Two" });
    await client.next("reply.delta");
    client.send({ type: "clear" });
    await client.next("cleared");
    await settle();

    expect(client.events.filter((event) => event.type === "reply.end")).toHaveLength(1);
    expect(await savedMessages("ada")).toEqual([]);
    // And it's ready for the next message straight away.
    const { reply } = await ask(client, "Three");
    expect(reply.status).toBe("complete");
  });

  it("every open chat of the person follows along; other people's never do", async () => {
    const tab = await connect(await cookieFor("ada"));
    const otherTab = await connect(await cookieFor("ada"));
    const stranger = await connect(await cookieFor("grace"));
    await Promise.all([tab.next("hello"), otherTab.next("hello"), stranger.next("hello")]);

    const { message, reply } = await ask(tab, "Hi");
    expect((await otherTab.next("message")).message).toEqual(message);
    expect((await otherTab.next("reply.end")).message).toEqual(reply);
    otherTab.send({ type: "clear" });
    await tab.next("cleared");
    await settle();

    expect(stranger.events.map((event) => event.type)).toEqual(["hello"]);
  });

  it("answers one message at a time", async () => {
    const client = await connect(await cookieFor("ada"));
    client.send({ type: "send", id: crypto.randomUUID(), text: "First" });
    const second = crypto.randomUUID();
    client.send({ type: "send", id: second, text: "Second" });
    expect(await client.next("error")).toEqual({ type: "error", code: "busy", id: second });

    await client.next("reply.end");
    const { message } = await ask(client, "Second", second);
    expect(message.id).toBe(second);
  });

  it("allows only so many messages a minute", async () => {
    await stopServer();
    await startServer({ perMinute: 2 });
    const client = await connect(await cookieFor("ada"));
    await ask(client, "One");
    await ask(client, "Two");
    const third = crypto.randomUUID();
    client.send({ type: "send", id: third, text: "Three" });
    expect(await client.next("error")).toEqual({ type: "error", code: "rate_limited", id: third });
    expect(await savedMessages("ada")).toHaveLength(4);
  });

  it("saves a message sent twice once, and answers it once", async () => {
    const client = await connect(await cookieFor("ada"));
    const id = crypto.randomUUID();
    await ask(client, "Only once", id);
    client.send({ type: "send", id, text: "Only once" });
    expect((await client.next("message")).message.id).toBe(id);
    await settle();

    expect(client.events.filter((event) => event.type === "reply.start")).toHaveLength(1);
    expect(await savedMessages("ada")).toHaveLength(2);
  });

  it("refuses malformed events, and message ids that belong to someone else", async () => {
    const ada = await connect(await cookieFor("ada"));
    ada.send("not json");
    expect(await ada.next("error")).toEqual({ type: "error", code: "invalid", id: null });
    ada.send({ type: "send", id: "not-a-uuid", text: "Hi" } as unknown as ChatClientEvent);
    expect(await ada.next("error")).toMatchObject({ code: "invalid" });
    const blank = crypto.randomUUID();
    ada.send({ type: "send", id: blank, text: " \n " });
    expect(await ada.next("error")).toEqual({ type: "error", code: "invalid", id: blank });

    const id = crypto.randomUUID();
    await ask(ada, "Mine", id);
    const grace = await connect(await cookieFor("grace"));
    grace.send({ type: "send", id, text: "Mine now" });
    expect(await grace.next("error")).toEqual({ type: "error", code: "invalid", id });
    expect(await savedMessages("grace")).toEqual([]);
  });

  it("saves a reply that broke off with what arrived and how its responder says it failed", async () => {
    await stopServer();
    await startServer({
      async *responder() {
        yield "Half";
        throw new ReplyError("unavailable", "The model is overloaded");
      },
    });
    const client = await connect(await cookieFor("ada"));
    const { reply } = await ask(client, "Plan my day");
    expect(reply).toMatchObject({ text: "Half", status: "unavailable" });
    expect((await savedMessages("ada")).at(-1)).toMatchObject({
      _id: reply.id,
      text: "Half",
      status: "unavailable",
    });
  });

  it("shutting down hangs up every chat and saves a reply under way as failed", async () => {
    const client = await connect(await cookieFor("ada"));
    client.send({ type: "send", id: crypto.randomUUID(), text: "Plan my day" });
    const start = await client.next("reply.start");
    await client.next("reply.delta");

    await chat.close();
    expect(await client.closed).toBe(1001);
    const saved = await savedMessages("ada");
    expect(saved.at(-1)).toMatchObject({ _id: start.id, status: "failed" });
  });
});
