import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";

/*
 * What every call to Google's Gemini API shares: where it is, how it fails, and trying again
 * after a passing failure. https://ai.google.dev/api
 */

export const API = "https://generativelanguage.googleapis.com/v1beta";

/**
 * Why Gemini gave no answer, or not all of one:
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

export interface RequestOptions {
  fetch?: typeof fetch;
  /** The waits before trying a request again that failed for a passing reason; one per retry. */
  retryDelaysMs?: readonly number[];
}

const RETRY_DELAYS_MS = [1_000, 2_000];

/** The longest part of Google's error message kept for the logs. */
const DETAIL_LIMIT = 300;

export const apiErrorSchema = z.object({
  code: z.number().optional(),
  message: z.string().optional(),
  status: z.string().optional(),
});
type ApiError = z.infer<typeof apiErrorSchema>;

/** Busy, overloaded or timed out: another try may work. A quota (429) won't come back that soon. */
function retryable(status: number): boolean {
  return status === 408 || status >= 500;
}

export function apiError(status: number, error: ApiError | undefined): AiError {
  const name = [status, error?.status].filter(Boolean).join(" ");
  const detail = error?.message ? `: ${error.message.slice(0, DETAIL_LIMIT)}` : "";
  const kind = status === 429 || retryable(status) ? "unavailable" : "refused";
  return new AiError(kind, `Gemini answered ${name}${detail}`);
}

export function parseJson(text: string): unknown {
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

/**
 * POSTs `body` as JSON to a Gemini API `url` and returns the successful response, trying again
 * after a passing failure. Throws an AiError, or the signal's reason as soon as it aborts.
 */
export async function postJson(
  url: string,
  apiKey: string,
  body: unknown,
  signal: AbortSignal,
  { fetch: fetchImpl = fetch, retryDelaysMs = RETRY_DELAYS_MS }: RequestOptions = {},
): Promise<Response> {
  type Attempt = { response: Response } | { error: AiError; retry: boolean };

  async function attempt(): Promise<Attempt> {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: "POST",
        // In a header rather than the URL, so it never lands in a log.
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      signal.throwIfAborted();
      return {
        error: new AiError("unavailable", "Couldn't reach Gemini", { cause: error }),
        retry: true,
      };
    }
    if (response.ok) return { response };
    return { error: await responseError(response), retry: retryable(response.status) };
  }

  for (let tries = 0; ; tries += 1) {
    const result = await attempt();
    if ("response" in result) return result.response;
    const delay = retryDelaysMs[tries];
    if (!result.retry || delay === undefined) throw result.error;
    await sleep(delay, undefined, { signal });
  }
}
