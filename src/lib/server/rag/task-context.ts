import type { ChatMessage } from "@/lib/domain/chat";
import type { Task } from "@/lib/domain/task";
import { AiError } from "@/lib/server/ai/api";
import { listTasks } from "@/lib/server/task-service";
import { type DigestContext, planDigest, writeDigest } from "./task-digest";
import type { TaskIndex } from "./task-index";

/** What a reply is about: whose tasks, the conversation it answers, and when and where it is. */
export interface TaskContextRequest extends DigestContext {
  userId: string;
  /** Oldest first, ending with the message to answer. */
  conversation: readonly ChatMessage[];
}

/**
 * The person's tasks, as the assistant is told of them for one reply: the digest, plus what a
 * search finds for the message when not every task fits. Throws the signal's reason when it
 * aborts.
 */
export type TaskContext = (request: TaskContextRequest, signal: AbortSignal) => Promise<string>;

export interface TaskContextOptions {
  index: TaskIndex;
  /** The person's tasks, deleted ones left out. */
  tasksOf?: (userId: string) => Promise<Task[]>;
}

/** How many of the person's latest messages the search looks for. */
const QUERY_MESSAGES = 2;

/** The most of them searched for, in characters, keeping the newest. */
const QUERY_CHARS = 2_000;

/**
 * What to search for: the person's latest messages, so a follow-up such as "and the one about
 * taxes?" keeps its subject.
 */
export function searchText(conversation: readonly ChatMessage[]): string {
  return conversation
    .filter(({ role }) => role === "user")
    .slice(-QUERY_MESSAGES)
    .map(({ text }) => text.trim())
    .join("\n")
    .slice(-QUERY_CHARS);
}

export function taskContext({ index, tasksOf = listTasks }: TaskContextOptions): TaskContext {
  return async ({ userId, conversation, ...context }, signal) => {
    const tasks = await tasksOf(userId);
    const plan = planDigest(tasks, context);
    // Every task is listed already: nothing to search for.
    if (plan.unseen.length === 0) return writeDigest(plan, [], context);

    try {
      const ranked = await index.search(userId, tasks, searchText(conversation), signal);
      const unseen = new Set(plan.unseen.map(({ id }) => id));
      const found = ranked.filter(({ task }) => unseen.has(task.id)).map(({ task }) => task);
      return writeDigest(plan, found, context);
    } catch (error) {
      signal.throwIfAborted();
      // The search only adds to the reply, so the reply goes on without it. Gemini being busy
      // or out of quota is expected now and then; anything else is a bug or a database fault.
      if (error instanceof AiError) {
        console.warn(`[chat] task search ${error.kind}: ${error.message}`);
      } else {
        console.error("[chat] task search failed", error);
      }
      return writeDigest(plan, "unavailable", context);
    }
  };
}
