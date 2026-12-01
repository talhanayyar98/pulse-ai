import { describe, expect, it } from "vitest";
import { AiError } from "@/lib/server/ai/api";
import { createGeminiClient, type GeminiPrompt } from "@/lib/server/ai/gemini";

const CONFIG = { apiKey: "test-key", model: "gemini-test" };
const PROMPT: GeminiPrompt = {
  system: "Be brief.",
  turns: [
    { role: "user", text: "Hi" },
    { role: "model", text: "Hello!" },
    { role: "user", text: "Plan my day" },
  ],
};
const NO_WAITS = { retryDelaysMs: [0, 0] };

function event(chunk: unknown): string {
  return `data: ${JSON.stringify(chunk)}\r\n\r\n`;
}

function said(text: string, finishReason?: string, thought = false) {
  return {
    candidates: [
      { content: { role: "model", parts: [{ text, thought }] }, index: 0, finishReason },
    ],
  };
}

/** A body that streams `pieces`, then ends, or stays open with `hang`. */
function body(pieces: string[], { hang = false, onCancel = () => {} } = {}) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const piece of pieces) controller.enqueue(encoder.encode(piece));
      if (!hang) controller.close();
    },
    cancel: onCancel,
  });
}

function ok(...pieces: string[]): Response {
  return new Response(body(pieces), { headers: { "content-type": "text/event-stream" } });
}

function failure(status: number, error?: { message: string; status: string }): Response {
  return new Response(error ? JSON.stringify({ error: { code: status, ...error } }) : "", {
    status,
  });
}

/** A fetch that answers each call with the next of `answers` (an Error is thrown instead). */
function fakeFetch(...answers: (Response | Error)[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch: typeof globalThis.fetch = async (input, init = {}) => {
    calls.push({ url: String(input), init });
    const answer = answers.shift();
    if (!answer) throw new Error("No answer left");
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { fetch, calls };
}

/** Reads a whole reply: the text that arrived, and how it ended. */
async function read(stream: AsyncGenerator<string>) {
  const text: string[] = [];
  try {
    for await (const piece of stream) text.push(piece);
    return { text, error: null };
  } catch (error) {
    return { text, error };
  }
}

describe("Gemini client", () => {
  it("posts the prompt to the model's streaming endpoint, with the key in a header", async () => {
    const { fetch, calls } = fakeFetch(ok(event(said("Sure", "STOP"))));
    const client = createGeminiClient(CONFIG, { fetch });
    expect(await read(client.stream(PROMPT, AbortSignal.timeout(5_000)))).toEqual({
      text: ["Sure"],
      error: null,
    });

    const [call] = calls;
    expect(call?.url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-test:streamGenerateContent?alt=sse",
    );
    expect(call?.init.method).toBe("POST");
    expect(call?.init.headers).toMatchObject({ "x-goog-api-key": "test-key" });
    expect(JSON.parse(String(call?.init.body))).toEqual({
      systemInstruction: { parts: [{ text: "Be brief." }] },
      contents: [
        { role: "user", parts: [{ text: "Hi" }] },
        { role: "model", parts: [{ text: "Hello!" }] },
        { role: "user", parts: [{ text: "Plan my day" }] },
      ],
    });
  });

  it("streams the reply's text as it arrives, leaving out the model's thoughts", async () => {
    const { fetch } = fakeFetch(
      ok(
        event(said("Weighing the options…", undefined, true)),
        event(said("Start with ")),
        event(said("the report.", "STOP")),
        event({ usageMetadata: { totalTokenCount: 42 } }),
      ),
    );
    const client = createGeminiClient(CONFIG, { fetch });
    expect(await read(client.stream(PROMPT, AbortSignal.timeout(5_000)))).toEqual({
      text: ["Start with ", "the report."],
      error: null,
    });
  });

  it("keeps a character whose bytes arrive in two pieces", async () => {
    const bytes = new TextEncoder().encode(event(said("Coffee ☕ first", "STOP")));
    const split = bytes.indexOf(0xe2) + 1; // inside ☕ (E2 98 95)
    const halves = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, split));
        controller.enqueue(bytes.slice(split));
        controller.close();
      },
    });
    const { fetch } = fakeFetch(new Response(halves));
    const { text } = await read(
      createGeminiClient(CONFIG, { fetch }).stream(PROMPT, AbortSignal.timeout(5_000)),
    );
    expect(text).toEqual(["Coffee ☕ first"]);
  });

  it("tries again after a busy server or a dropped connection", async () => {
    const { fetch, calls } = fakeFetch(
      failure(503, { message: "The model is overloaded.", status: "UNAVAILABLE" }),
      new TypeError("fetch failed"),
      ok(event(said("Made it", "STOP"))),
    );
    const client = createGeminiClient(CONFIG, { fetch, ...NO_WAITS });
    expect(await read(client.stream(PROMPT, AbortSignal.timeout(5_000)))).toEqual({
      text: ["Made it"],
      error: null,
    });
    expect(calls).toHaveLength(3);
  });

  it("gives up as unavailable when the retries run out, or at once over a quota", async () => {
    const busy = fakeFetch(failure(503), failure(500), failure(504));
    const { error } = await read(
      createGeminiClient(CONFIG, { fetch: busy.fetch, ...NO_WAITS }).stream(
        PROMPT,
        AbortSignal.timeout(5_000),
      ),
    );
    expect(error).toMatchObject({ kind: "unavailable", message: "Gemini answered 504" });
    expect(busy.calls).toHaveLength(3);

    const quota = fakeFetch(
      failure(429, { message: "Quota exceeded", status: "RESOURCE_EXHAUSTED" }),
    );
    const limited = await read(
      createGeminiClient(CONFIG, { fetch: quota.fetch, ...NO_WAITS }).stream(
        PROMPT,
        AbortSignal.timeout(5_000),
      ),
    );
    expect(limited.error).toMatchObject({
      kind: "unavailable",
      message: "Gemini answered 429 RESOURCE_EXHAUSTED: Quota exceeded",
    });
    expect(quota.calls).toHaveLength(1);
  });

  it("is refused, without retrying, when the key or model is wrong", async () => {
    const { fetch, calls } = fakeFetch(
      failure(400, { message: "API key not valid.", status: "INVALID_ARGUMENT" }),
    );
    const { error } = await read(
      createGeminiClient(CONFIG, { fetch, ...NO_WAITS }).stream(PROMPT, AbortSignal.timeout(5_000)),
    );
    expect(error).toBeInstanceOf(AiError);
    expect(error).toMatchObject({
      kind: "refused",
      message: "Gemini answered 400 INVALID_ARGUMENT: API key not valid.",
    });
    expect(calls).toHaveLength(1);
  });

  it("says when the safety filters turned down the prompt or ended the reply", async () => {
    const prompt = fakeFetch(ok(event({ promptFeedback: { blockReason: "SAFETY" } })));
    const refused = await read(
      createGeminiClient(CONFIG, { fetch: prompt.fetch }).stream(
        PROMPT,
        AbortSignal.timeout(5_000),
      ),
    );
    expect(refused).toMatchObject({ text: [], error: { kind: "blocked" } });

    const midway = fakeFetch(ok(event(said("Half of it")), event(said("", "SAFETY"))));
    const cut = await read(
      createGeminiClient(CONFIG, { fetch: midway.fetch }).stream(
        PROMPT,
        AbortSignal.timeout(5_000),
      ),
    );
    expect(cut).toMatchObject({ text: ["Half of it"], error: { kind: "blocked" } });
  });

  it("calls an empty, unreadable or oddly ended reply a bad response", async () => {
    const answers = [
      ok(event(said("", "STOP"))),
      ok("data: not json\r\n\r\n"),
      ok(event(said("Hm", "OTHER"))),
    ];
    for (const answer of answers) {
      const { fetch } = fakeFetch(answer);
      const { error } = await read(
        createGeminiClient(CONFIG, { fetch }).stream(PROMPT, AbortSignal.timeout(5_000)),
      );
      expect(error).toMatchObject({ kind: "bad_response" });
    }
  });

  it("reads an error streamed in the middle of a reply", async () => {
    const { fetch } = fakeFetch(
      ok(event(said("Half")), event({ error: { code: 503, message: "Overloaded" } })),
    );
    const { text, error } = await read(
      createGeminiClient(CONFIG, { fetch }).stream(PROMPT, AbortSignal.timeout(5_000)),
    );
    expect(text).toEqual(["Half"]);
    expect(error).toMatchObject({
      kind: "unavailable",
      message: "Gemini answered 503: Overloaded",
    });
  });

  it("gives up as unavailable when Gemini goes quiet, and stops the download", async () => {
    let cancelled = false;
    const quiet = body([event(said("Hel"))], { hang: true, onCancel: () => (cancelled = true) });
    const { fetch } = fakeFetch(new Response(quiet));
    const client = createGeminiClient(CONFIG, { fetch, idleMs: 20 });
    const { text, error } = await read(client.stream(PROMPT, AbortSignal.timeout(5_000)));
    expect(text).toEqual(["Hel"]);
    expect(error).toMatchObject({ kind: "unavailable", message: "Gemini sent nothing for 0.02 s" });
    expect(cancelled).toBe(true);
  });

  it("stops at once with the signal's reason when the caller aborts", async () => {
    let cancelled = false;
    const open = body([event(said("Hel"))], { hang: true, onCancel: () => (cancelled = true) });
    const { fetch } = fakeFetch(new Response(open));
    const controller = new AbortController();
    const stream = createGeminiClient(CONFIG, { fetch }).stream(PROMPT, controller.signal);

    expect(await stream.next()).toEqual({ done: false, value: "Hel" });
    const next = stream.next();
    controller.abort("stopped");
    await expect(next).rejects.toBe("stopped");
    expect(cancelled).toBe(true);
  });
});
