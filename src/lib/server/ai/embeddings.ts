import { z } from "zod";
import { API, AiError, parseJson, postJson, type RequestOptions } from "./api";

/*
 * Gemini's text embeddings, over plain fetch (models.batchEmbedContents): vectors whose
 * closeness says how alike two texts are in meaning. https://ai.google.dev/api/embeddings
 */

export interface EmbeddingConfig {
  apiKey: string;
  /** A model id such as "gemini-embedding-2". */
  model: string;
}

export interface EmbeddingOptions extends RequestOptions {
  /** Gives up on a request that takes longer than this. */
  timeoutMs?: number;
}

export interface EmbeddingClient {
  readonly model: string;
  /**
   * One vector of EMBEDDING_DIMENSIONS numbers and length 1 per text, in the same order, so the
   * dot product of two is their cosine similarity. Throws an AiError, or the signal's reason as
   * soon as it aborts.
   */
  embed(texts: readonly string[], signal: AbortSignal): Promise<number[][]>;
}

/**
 * The length of each vector. Gemini's models make 3072 by default; 768 of them still tell a
 * person's tasks apart well, at a quarter of the storage.
 */
export const EMBEDDING_DIMENSIONS = 768;

/** The most texts one batchEmbedContents request takes. */
const BATCH_SIZE = 100;

const TIMEOUT_MS = 30_000;

const responseSchema = z.object({
  embeddings: z.array(z.object({ values: z.array(z.number()) })),
});

/** `vector` scaled to length 1; Gemini sends shortened vectors that way, but it's not promised. */
function unit(vector: number[]): number[] {
  const length = Math.hypot(...vector);
  if (length === 0) throw new AiError("bad_response", "Gemini sent an empty embedding");
  return vector.map((value) => value / length);
}

export function createEmbeddingClient(
  { apiKey, model }: EmbeddingConfig,
  { timeoutMs = TIMEOUT_MS, ...request }: EmbeddingOptions = {},
): EmbeddingClient {
  const url = `${API}/models/${encodeURIComponent(model)}:batchEmbedContents`;

  async function embedBatch(texts: readonly string[], signal: AbortSignal): Promise<number[][]> {
    const body = {
      requests: texts.map((text) => ({
        model: `models/${model}`,
        content: { parts: [{ text }] },
        outputDimensionality: EMBEDDING_DIMENSIONS,
      })),
    };
    const response = await postJson(url, apiKey, body, signal, request);
    const parsed = responseSchema.safeParse(parseJson(await response.text()));
    if (!parsed.success) throw new AiError("bad_response", "Gemini sent unreadable embeddings");
    const vectors = parsed.data.embeddings.map(({ values }) => values);
    if (vectors.length !== texts.length) {
      throw new AiError(
        "bad_response",
        `Gemini sent ${vectors.length} embeddings for ${texts.length} texts`,
      );
    }
    const odd = vectors.find((vector) => vector.length !== EMBEDDING_DIMENSIONS);
    if (odd) {
      throw new AiError(
        "bad_response",
        `Gemini sent an embedding of ${odd.length} numbers, not ${EMBEDDING_DIMENSIONS}`,
      );
    }
    return vectors.map(unit);
  }

  return {
    model,
    async embed(texts, signal) {
      const vectors: number[][] = [];
      // One batch after another, to stay gentle on the per-minute quota.
      for (let start = 0; start < texts.length; start += BATCH_SIZE) {
        const timeout = AbortSignal.timeout(timeoutMs);
        try {
          const batch = texts.slice(start, start + BATCH_SIZE);
          vectors.push(...(await embedBatch(batch, AbortSignal.any([signal, timeout]))));
        } catch (error) {
          signal.throwIfAborted();
          if (timeout.aborted) {
            throw new AiError("unavailable", `Gemini took over ${timeoutMs / 1000} s to embed`);
          }
          if (error instanceof AiError) throw error;
          throw new AiError("unavailable", "Gemini's embeddings broke off", { cause: error });
        }
      }
      return vectors;
    },
  };
}
