import { describe, expect, it } from "vitest";
import { AiError } from "@/lib/server/ai/api";
import { createEmbeddingClient, EMBEDDING_DIMENSIONS } from "@/lib/server/ai/embeddings";

const CONFIG = { apiKey: "test-key", model: "embedding-test" };
const NO_WAITS = { retryDelaysMs: [0, 0] };

/** A vector of the right length: `head` first, zeros after. */
function vector(...head: number[]): number[] {
  return [...head, ...Array.from({ length: EMBEDDING_DIMENSIONS - head.length }, () => 0)];
}

function embeddings(...vectors: number[][]): Response {
  return Response.json({ embeddings: vectors.map((values) => ({ values })) });
}

/** One embedding per text the request asks for, each [index + 1, 0, …]. */
function echo(init: RequestInit): Response {
  const { requests } = JSON.parse(String(init.body)) as { requests: unknown[] };
  return embeddings(...requests.map((_, index) => vector(index + 1)));
}

type Answer = Response | Error | ((init: RequestInit) => Response);

/** A fetch that answers each call with the next of `answers` (an Error is thrown instead). */
function fakeFetch(...answers: Answer[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch: typeof globalThis.fetch = async (input, init = {}) => {
    calls.push({ url: String(input), init });
    const answer = answers.shift();
    if (!answer) throw new Error("No answer left");
    if (answer instanceof Error) throw answer;
    return typeof answer === "function" ? answer(init) : answer;
  };
  return { fetch, calls };
}

/** A fetch that never answers, until its request is aborted. */
const hangingFetch: typeof globalThis.fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  });

async function failureOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected a failure");
}

describe("Embedding client", () => {
  it("posts the texts in one batch to the model, with the key in a header", async () => {
    const { fetch, calls } = fakeFetch(echo);
    const client = createEmbeddingClient(CONFIG, { fetch });
    await client.embed(["Dentist", "Taxes"], AbortSignal.timeout(5_000));

    const [call] = calls;
    expect(call?.url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/embedding-test:batchEmbedContents",
    );
    expect(call?.init.method).toBe("POST");
    expect(call?.init.headers).toMatchObject({ "x-goog-api-key": "test-key" });
    expect(JSON.parse(String(call?.init.body))).toEqual({
      requests: [
        {
          model: "models/embedding-test",
          content: { parts: [{ text: "Dentist" }] },
          outputDimensionality: EMBEDDING_DIMENSIONS,
        },
        {
          model: "models/embedding-test",
          content: { parts: [{ text: "Taxes" }] },
          outputDimensionality: EMBEDDING_DIMENSIONS,
        },
      ],
    });
  });

  it("gives back each text's vector in order, scaled to length 1", async () => {
    const { fetch } = fakeFetch(embeddings(vector(3, 4), vector(0, 0, 2)));
    const client = createEmbeddingClient(CONFIG, { fetch });
    const [first, second] = await client.embed(["a", "b"], AbortSignal.timeout(5_000));
    expect(first?.slice(0, 3)).toEqual([0.6, 0.8, 0]);
    expect(second?.slice(0, 3)).toEqual([0, 0, 1]);
    expect(first).toHaveLength(EMBEDDING_DIMENSIONS);
  });

  it("sends more than a hundred texts in batches of a hundred, one after another", async () => {
    const { fetch, calls } = fakeFetch(echo, echo, echo);
    const texts = Array.from({ length: 250 }, (_, index) => `Task ${index}`);
    const vectors = await createEmbeddingClient(CONFIG, { fetch }).embed(
      texts,
      AbortSignal.timeout(5_000),
    );
    const sizes = calls.map(
      ({ init }) => (JSON.parse(String(init.body)) as { requests: unknown[] }).requests.length,
    );
    expect(sizes).toEqual([100, 100, 50]);
    expect(vectors).toHaveLength(250);
  });

  it("tries again after a busy server, but not over a quota", async () => {
    const busy = fakeFetch(new Response("", { status: 503 }), echo);
    await expect(
      createEmbeddingClient(CONFIG, { fetch: busy.fetch, ...NO_WAITS }).embed(
        ["a"],
        AbortSignal.timeout(5_000),
      ),
    ).resolves.toHaveLength(1);
    expect(busy.calls).toHaveLength(2);

    const quota = fakeFetch(
      Response.json(
        { error: { code: 429, message: "Quota exceeded", status: "RESOURCE_EXHAUSTED" } },
        { status: 429 },
      ),
    );
    const error = await failureOf(
      createEmbeddingClient(CONFIG, { fetch: quota.fetch, ...NO_WAITS }).embed(
        ["a"],
        AbortSignal.timeout(5_000),
      ),
    );
    expect(error).toBeInstanceOf(AiError);
    expect(error).toMatchObject({
      kind: "unavailable",
      message: "Gemini answered 429 RESOURCE_EXHAUSTED: Quota exceeded",
    });
    expect(quota.calls).toHaveLength(1);
  });

  it("turns down answers it can't use", async () => {
    const answers = [
      [Response.json({ nothing: true }), "Gemini sent unreadable embeddings"],
      [embeddings(vector(1)), "Gemini sent 1 embeddings for 2 texts"],
      [
        embeddings([1, 2], [3, 4]),
        `Gemini sent an embedding of 2 numbers, not ${EMBEDDING_DIMENSIONS}`,
      ],
      [embeddings(vector(), vector(1)), "Gemini sent an empty embedding"],
    ] as const;
    for (const [answer, message] of answers) {
      const { fetch } = fakeFetch(answer);
      const error = await failureOf(
        createEmbeddingClient(CONFIG, { fetch }).embed(["a", "b"], AbortSignal.timeout(5_000)),
      );
      expect(error).toMatchObject({ kind: "bad_response", message });
    }
  });

  it("gives up as unavailable when a request takes too long", async () => {
    const client = createEmbeddingClient(CONFIG, { fetch: hangingFetch, timeoutMs: 20 });
    const error = await failureOf(client.embed(["a"], AbortSignal.timeout(5_000)));
    expect(error).toMatchObject({
      kind: "unavailable",
      message: "Gemini took over 0.02 s to embed",
    });
  });

  it("stops with the caller's reason as soon as the caller aborts", async () => {
    const controller = new AbortController();
    const embedding = createEmbeddingClient(CONFIG, { fetch: hangingFetch }).embed(
      ["a"],
      controller.signal,
    );
    controller.abort("stopped");
    await expect(embedding).rejects.toBe("stopped");
  });
});
