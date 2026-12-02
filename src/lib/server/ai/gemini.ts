import { z } from "zod";
import {
  API,
  AiError,
  apiError,
  apiErrorSchema,
  parseJson,
  postJson,
  type RequestOptions,
} from "./api";
import { MINUTE_MS } from "@/lib/domain/duration";
import { sseData } from "./sse";

/*
 * Gemini's replies, over plain fetch: one streaming call (models.streamGenerateContent with
 * alt=sse) is all the chat needs. https://ai.google.dev/api/generate-content
 */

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

export interface GeminiOptions extends RequestOptions {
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

/** Thinking models can be quiet for a while before their first words. */
const IDLE_MS = MINUTE_MS;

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
  { idleMs = IDLE_MS, ...request }: GeminiOptions = {},
): GeminiClient {
  const url = `${API}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;

  /** Starts the reply, trying again after a passing failure. */
  async function open({ system, turns }: GeminiPrompt, signal: AbortSignal) {
    const body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map(({ role, text }) => ({ role, parts: [{ text }] })),
    };
    const response = await postJson(url, apiKey, body, signal, request);
    if (!response.body) throw new AiError("bad_response", "Gemini's answer was empty");
    return response.body;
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
