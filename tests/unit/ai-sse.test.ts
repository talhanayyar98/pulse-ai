import { describe, expect, it } from "vitest";
import { sseData } from "@/lib/server/ai/sse";

async function* piecesOf(...pieces: string[]): AsyncGenerator<string> {
  for (const piece of pieces) yield piece;
}

async function dataOf(...pieces: string[]): Promise<string[]> {
  const events: string[] = [];
  for await (const data of sseData(piecesOf(...pieces))) events.push(data);
  return events;
}

describe("sseData", () => {
  it("reads each event's data, whatever line endings the stream uses", async () => {
    expect(await dataOf('data: {"a":1}\r\n\r\ndata: {"b":2}\r\n\r\n')).toEqual([
      '{"a":1}',
      '{"b":2}',
    ]);
    expect(await dataOf("data: one\n\ndata: two\r\rdata: three\r\n\r\n")).toEqual([
      "one",
      "two",
      "three",
    ]);
  });

  it("gives the same events however the text is split, between CR and LF included", async () => {
    const stream = "data: first\r\ndata: line\r\n\r\n: comment\r\ndata: second\r\n\r\n";
    const whole = await dataOf(stream);
    expect(whole).toEqual(["first\nline", "second"]);
    for (let at = 1; at < stream.length; at += 1) {
      expect(await dataOf(stream.slice(0, at), stream.slice(at))).toEqual(whole);
    }
    expect(await dataOf(...stream)).toEqual(whole);
  });

  it("drops one space after the colon and keeps the rest", async () => {
    expect(await dataOf("data:tight\n\ndata:  roomy \n\ndata\n\n")).toEqual([
      "tight",
      " roomy ",
      "",
    ]);
  });

  it("skips comments, other fields and events without data", async () => {
    expect(
      await dataOf(": keep-alive\n\nevent: ping\nid: 7\nretry: 1000\n\ndata: real\nevent: x\n\n"),
    ).toEqual(["real"]);
  });

  it("still reads an event the stream ends in the middle of", async () => {
    expect(await dataOf("data: done\n\ndata: last words")).toEqual(["done", "last words"]);
    expect(await dataOf("data: last\r")).toEqual(["last"]);
    expect(await dataOf("")).toEqual([]);
  });
});
