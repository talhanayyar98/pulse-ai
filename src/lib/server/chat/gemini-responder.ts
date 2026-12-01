import { FALLBACK_TIME_ZONE, type Settings } from "@/lib/domain/settings";
import { AiError, type AiErrorKind, type GeminiClient } from "@/lib/server/ai/gemini";
import { promptTurns, systemPrompt } from "./prompt";
import { type ChatResponder, ReplyError, type ReplyFailure } from "./responder";

/** How each way of Gemini failing leaves the reply. */
const FAILURE: Record<AiErrorKind, ReplyFailure> = {
  unavailable: "unavailable",
  blocked: "blocked",
  refused: "failed",
  bad_response: "failed",
};

export interface GeminiResponderOptions {
  client: GeminiClient;
  /** The person's settings: their time zone and first day of the week. */
  settingsOf: (userId: string) => Promise<Settings>;
  now?: () => Date;
}

/** Replies written by Gemini, which is told the date and time where the person is. */
export function geminiResponder({
  client,
  settingsOf,
  now = () => new Date(),
}: GeminiResponderOptions): ChatResponder {
  return async function* reply({ userId, conversation }, signal) {
    const { timeZone, weekStartsOn } = await settingsOf(userId);
    const system = systemPrompt({
      now: now(),
      timeZone: timeZone ?? FALLBACK_TIME_ZONE,
      weekStartsOn,
    });
    try {
      yield* client.stream({ system, turns: promptTurns(conversation) }, signal);
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      throw new ReplyError(FAILURE[error.kind], error.message, { cause: error });
    }
  };
}
