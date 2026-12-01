import { FALLBACK_TIME_ZONE, type Settings } from "@/lib/domain/settings";
import { AiError, type AiErrorKind } from "@/lib/server/ai/api";
import type { GeminiClient } from "@/lib/server/ai/gemini";
import type { TaskContext } from "@/lib/server/rag/task-context";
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
  /** What the assistant is told of the person's tasks for a reply. */
  tasksFor: TaskContext;
  now?: () => Date;
}

/**
 * Replies written by Gemini, which is told the date and time where the person is, and their
 * tasks that bear on the message.
 */
export function geminiResponder({
  client,
  settingsOf,
  tasksFor,
  now = () => new Date(),
}: GeminiResponderOptions): ChatResponder {
  return async function* reply({ userId, conversation }, signal) {
    const settings = await settingsOf(userId);
    const context = {
      now: now(),
      timeZone: settings.timeZone ?? FALLBACK_TIME_ZONE,
      weekStartsOn: settings.weekStartsOn,
    };
    const tasks = await tasksFor({ userId, conversation, ...context }, signal);
    const system = systemPrompt({ ...context, tasks });
    try {
      yield* client.stream({ system, turns: promptTurns(conversation) }, signal);
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      throw new ReplyError(FAILURE[error.kind], error.message, { cause: error });
    }
  };
}
