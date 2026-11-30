import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chunksOf, openStandIn, standInReply } from "@/lib/client/chat/stand-in";
import type { ChatServerEvent } from "@/lib/domain/chat";

const TIMING = { thinkMs: 600, chunkMs: 40 };

function open() {
  const events: ChatServerEvent[] = [];
  const transport = openStandIn((event) => events.push(event), TIMING);
  const types = () => events.map((event) => event.type);
  const sent = (text: string) => transport.send({ type: "send", id: "u1", text });
  return { transport, events, types, sent };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("standInReply / chunksOf", () => {
  it("says no assistant is connected and quotes the message, shortened when long", () => {
    expect(standInReply("What's due?")).toMatch(/^No assistant is connected yet.*“What's due\?”$/);
    const long = standInReply("word ".repeat(100).trim());
    expect(long).toMatch(/…”$/);
    expect(long.length).toBeLessThan(400);
  });

  it("splits into words that join back to the same text", () => {
    const text = "Plan my\nday  please";
    expect(chunksOf(text)).toEqual(["Plan ", "my\n", "day  ", "please"]);
    expect(chunksOf(text).join("")).toBe(text);
  });
});

describe("openStandIn", () => {
  it("says hello with an empty history on its own turn", () => {
    const { events } = open();
    expect(events).toEqual([]);
    vi.advanceTimersByTime(0);
    expect(events).toEqual([{ type: "hello", messages: [] }]);
  });

  it("confirms the message, thinks, then streams the whole reply and saves it", () => {
    const { events, types, sent } = open();
    vi.advanceTimersByTime(0);
    sent("  Plan my day ");
    expect(events[1]).toMatchObject({
      type: "message",
      message: { id: "u1", role: "user", text: "Plan my day", status: "complete" },
    });
    expect(events[2]).toMatchObject({ type: "reply.start", replyTo: "u1" });

    vi.advanceTimersByTime(TIMING.thinkMs - 1);
    expect(types()).toEqual(["hello", "message", "reply.start"]);

    vi.runAllTimers();
    const expected = standInReply("Plan my day");
    const deltas = events.flatMap((event) => (event.type === "reply.delta" ? [event.text] : []));
    expect(deltas).toEqual(chunksOf(expected));
    expect(events.at(-1)).toMatchObject({
      type: "reply.end",
      message: { role: "assistant", text: expected, status: "complete", replyTo: "u1" },
    });
  });

  it("stop ends the reply where it got to, marked stopped", () => {
    const { events, types, transport, sent } = open();
    sent("Plan my day");
    vi.advanceTimersByTime(TIMING.thinkMs + TIMING.chunkMs);
    transport.send({ type: "stop" });

    const arrived = chunksOf(standInReply("Plan my day")).slice(0, 2).join("");
    expect(events.at(-1)).toMatchObject({
      type: "reply.end",
      message: { text: arrived, status: "stopped" },
    });
    const count = events.length;
    vi.runAllTimers();
    expect(events).toHaveLength(count);
    expect(types().filter((type) => type === "reply.end")).toHaveLength(1);
  });

  it("stop before the first chunk saves an empty stopped reply; stop with none does nothing", () => {
    const { events, transport, sent } = open();
    vi.advanceTimersByTime(0);
    transport.send({ type: "stop" });
    expect(events).toHaveLength(1);

    sent("Hi");
    transport.send({ type: "stop" });
    expect(events.at(-1)).toMatchObject({
      type: "reply.end",
      message: { text: "", status: "stopped" },
    });
  });

  it("answers one message at a time and ignores blank ones", () => {
    const { types, transport, sent } = open();
    vi.advanceTimersByTime(0);
    sent("First");
    transport.send({ type: "send", id: "u2", text: "Second" });
    transport.send({ type: "send", id: "u3", text: "   " });
    expect(types()).toEqual(["hello", "message", "reply.start"]);
  });

  it("clear drops the reply in progress and says cleared", () => {
    const { events, types, transport, sent } = open();
    vi.advanceTimersByTime(0);
    sent("Hi");
    vi.advanceTimersByTime(TIMING.thinkMs);
    transport.send({ type: "clear" });
    expect(events.at(-1)).toEqual({ type: "cleared" });
    const count = events.length;
    vi.runAllTimers();
    expect(events).toHaveLength(count);
    // A new message can be sent straight away.
    sent("Again");
    expect(types().slice(-2)).toEqual(["message", "reply.start"]);
  });

  it("close stops everything, hello included", () => {
    const { events, transport } = open();
    transport.close();
    vi.runAllTimers();
    expect(events).toEqual([]);
  });
});
