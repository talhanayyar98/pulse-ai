import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { sseData } from "./sse";

/*
 * Google's Gemini API, over plain fetch: one streaming call (models.streamGenerateContent with
 * alt=sse) is all the chat needs. https://ai.google.dev/api/generate-content
 */

const API = "https://generativelanguage.googleapis.com/v1beta";

export interface GeminiConfig {
  apiKey: string;
  /** A model id such as "gemini-3.5-flash-lite". */
  model: string;
}

/** One turn of a conversation: the person's ("user") or the model's. */
export interface GeminiTurn {
  role: "user" | "model";
  text: string;
}

export interface GeminiPrompt {
  /** The system instruction: who the model is and how it answers. */
  system: string;
  /** Oldest first, starting and ending with the person's turn. */
  turns: readonly GeminiTurn[];
}

/**
 * Why Gemini gave no reply, or not all of one:
 * - unavailable: busy, out of quota, unreachable or silent for too long; worth trying later;
 * - blocked: its safety filters turned down the prompt or ended the reply;
 * - refused: it turned the request down (a wrong key or model id, say), which needs fixing here;
 * - bad_response: an answer that can't be used (unreadable, empty, or ended for another reason).
 */
export type AiErrorKind = "unavailable" | "blocked" | "refused" | "bad_response";

export class AiError extends Error {
  readonly kind: AiErrorKind;

  constructor(kind: AiErrorKind, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "AiError";
    this.kind = kind;
  }
}

export interface GeminiOptions {
  fetch?: typeof fetch;
  /** The waits before trying a request again that failed for a passing reason; one per retry. */
  retryDelaysMs?: readonly number[];
  /** Gives up when nothing arrives for this long, before the reply starts or within it. */
  idleMs?: number;
}

export interface GeminiClient {
  readonly model: string;
  /**
   * The reply's text, piece by piece as it's written. Throws an AiError, or the signal's reason
   * as soon as it aborts.
   */
  stream(prompt: GeminiPrompt, signal: AbortSignal): AsyncGenerator<string>;
}

const RETRY_DELAYS_MS = [1_000, 2_000];

/** Thinking models can be quiet for a while before their first words. */
const IDLE_MS = 60_000;

/** Endings of a reply that finished as it should (MAX_TOKENS: at the length limit). */
const FINISHED = new Set(["FINISH_REASON_UNSPECIFIED", "STOP", "MAX_TOKENS"]);

/** Endings of a reply that the safety filters (or an unsupported language) cut off. */
const BLOCKED = new Set([
  "SAFETY",
  "RECITATION",
  "LANGUAGE",
  "BLOCKLIST",
  "PROHIBITED_CONTENT",
  "SPII",
]);

/** The longest part of Google's error message kept for the logs. */
const DETAIL_LIMIT = 300;

const apiErrorSchema = z.object({
  code: z.number().optional(),
  message: z.string().optional(),
  status: z.string().optional(),
});
type ApiError = z.infer<typeof apiErrorSchema>;

/** One streamed piece of a reply, keeping only what's read here. */
const chunkSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z
              .array(z.object({ text: z.string().optional(), thought: z.boolean().optional() }))
              .optional(),
          })
          .optional(),
        finishReason: z.string().optional(),
      }),
    )
    .optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
  error: apiErrorSchema.optional(),
});

/** Busy, overloaded or timed out: another try may work. A quota (429) won't come back that soon. */
function retryable(status: number): boolean {
  return status === 408 || status >= 500;
}

function apiError(status: number, error: ApiError | undefined): AiError {
  const name = [status, error?.status].filter(Boolean).join(" ");
  const detail = error?.message ? `: ${error.message.slice(0, DETAIL_LIMIT)}` : "";
  const kind = status === 429 || retryable(status) ? "unavailable" : "refused";
  return new AiError(kind, `Gemini answered ${name}${detail}`);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function responseError(response: Response): Promise<AiError> {
  const body = await response.text().catch(() => "");
  const parsed = z.object({ error: apiErrorSchema }).safeParse(parseJson(body));
  return apiError(response.status, parsed.success ? parsed.data.error : undefined);
}

/** A piece's text (thoughts left out) and how the reply ended, if it did. */
function readChunk(data: string): { text: string; finish: string | null } {
  const parsed = chunkSchema.safeParse(parseJson(data));
  if (!parsed.success) throw new AiError("bad_response", "Gemini streamed something unreadable");
  const { candidates, promptFeedback, error } = parsed.data;
  if (error) throw apiError(error.code ?? 500, error);
  const blockReason = promptFeedback?.blockReason;
  if (blockReason && blockReason !== "BLOCK_REASON_UNSPECIFIED") {
    throw new AiError("blocked", `Gemini blocked the prompt (${blockReason})`);
  }
  const candidate = candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  return {
    text: parts.map((part) => (part.thought ? "" : (part.text ?? ""))).join(""),
    finish: candidate?.finishReason ?? null,
  };
}

/** Aborts when `touch` hasn't been called for `ms`. */
function idleTimer(ms: number) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const touch = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      controller.abort(new AiError("unavailable", `Gemini sent nothing for ${ms / 1000} s`));
    }, ms);
  };
  touch();
  return { signal: controller.signal, touch, stop: () => clearTimeout(timer) };
}

/**
 * A response body as text, piece by piece; `onPiece` hears of each one. Aborting, or leaving
 * early, stops the download.
 */
async function* textOf(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  onPiece: () => void,
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const cancel = () => void reader.cancel().catch(() => undefined);
  signal.addEventListener("abort", cancel, { once: true });
  try {
    for (;;) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) {
        yield decoder.decode();
        return;
      }
      onPiece();
      // `stream` keeps a character split between pieces until the rest of it arrives.
      yield decoder.decode(value, { stream: true });
    }
  } finally {
    signal.removeEventListener("abort", cancel);
    cancel();
  }
}

export function createGeminiClient(
  { apiKey, model }: GeminiConfig,
  {
    fetch: fetchImpl = fetch,
    retryDelaysMs = RETRY_DELAYS_MS,
    idleMs = IDLE_MS,
  }: GeminiOptions = {},
): GeminiClient {
  const url = `${API}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;

  type Attempt = { body: ReadableStream<Uint8Array> } | { error: AiError; retry: boolean };

  async function attempt({ system, turns }: GeminiPrompt, signal: AbortSignal): Promise<Attempt> {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: "POST",
        // In a header rather than the URL, so it never lands in a log.
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: turns.map(({ role, text }) => ({ role, parts: [{ text }] })),
        }),
        signal,
      });
    } catch (error) {
      signal.throwIfAborted();
      return {
        error: new AiError("unavailable", "Couldn't reach Gemini", { cause: error }),
        retry: true,
      };
    }
    if (!response.ok) {
      return { error: await responseError(response), retry: retryable(response.status) };
    }
    if (!response.body) {
      return { error: new AiError("bad_response", "Gemini's answer was empty"), retry: false };
    }
    return { body: response.body };
  }

  /** Starts the reply, trying again after a passing failure. */
  async function open(prompt: GeminiPrompt, signal: AbortSignal) {
    for (let tries = 0; ; tries += 1) {
      const result = await attempt(prompt, signal);
      if ("body" in result) return result.body;
      const delay = retryDelaysMs[tries];
      if (!result.retry || delay === undefined) throw result.error;
      await sleep(delay, undefined, { signal });
    }
  }

  return {
    model,
    async *stream(prompt, signal) {
      const idle = idleTimer(idleMs);
      const abort = AbortSignal.any([signal, idle.signal]);
      try {
        const body = await open(prompt, abort);
        let replied = false;
        for await (const data of sseData(textOf(body, abort, idle.touch))) {
          const { text, finish } = readChunk(data);
          if (text !== "") {
            replied = true;
            yield text;
          }
          if (finish === null || FINISHED.has(finish)) continue;
          if (BLOCKED.has(finish)) {
            throw new AiError("blocked", `Gemini's safety filters ended the reply (${finish})`);
          }
          throw new AiError("bad_response", `Gemini ended the reply with ${finish}`);
        }
        if (!replied) throw new AiError("bad_response", "Gemini's reply was empty");
      } catch (error) {
        signal.throwIfAborted();
        idle.signal.throwIfAborted();
        if (error instanceof AiError) throw error;
        throw new AiError("unavailable", "Gemini's reply broke off", { cause: error });
      } finally {
        idle.stop();
      }
    },
  };
}
