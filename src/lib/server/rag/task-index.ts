import { createHash } from "node:crypto";
import { connectDb } from "@/lib/db/connect";
import { TaskEmbeddingModel } from "@/lib/db/models/task-embedding";
import type { Task } from "@/lib/domain/task";
import { EMBEDDING_DIMENSIONS, type EmbeddingClient } from "@/lib/server/ai/embeddings";

/*
 * Semantic search over a person's tasks. Each task's words are embedded once, kept in
 * task_embeddings, and embedded again only when they change; a question's embedding is then
 * compared with every task's here, in Node. That's quick for one person's tasks, and works on
 * any MongoDB (Atlas Vector Search would take over for far bigger collections).
 */

/**
 * The most tasks embedded while answering one message: a long history then catches up over a
 * few messages, rather than holding up one reply (and the quota).
 */
const EMBED_PER_SEARCH = 200;

/** The most of a description embedded: what a task is about shows early on. */
const DESCRIPTION_CHARS = 2_000;

export interface RankedTask {
  task: Task;
  /** Cosine similarity to the query: the higher, the closer in meaning. */
  score: number;
}

export interface TaskIndex {
  /**
   * Ranks `tasks` (all of the person's) by how well they match `query`, best first, after
   * bringing their stored embeddings in step: new and changed tasks are embedded, and the
   * embeddings of tasks that are gone are deleted. Tasks not embedded yet are left out. Throws
   * an AiError when Gemini can't embed, or the signal's reason when it aborts.
   */
  search(
    userId: string,
    tasks: readonly Task[],
    query: string,
    signal: AbortSignal,
  ): Promise<RankedTask[]>;
}

export interface TaskIndexOptions {
  perSearch?: number;
}

/**
 * What's embedded of a task, in the form gemini-embedding-2 asks of documents to retrieve:
 * its words, but not its status or dates, which change too often to embed again each time (and
 * which the prompt lists anyway).
 */
function taskDocument(task: Task): string {
  const parts = [
    task.labels.length > 0 ? `Labels: ${task.labels.join(", ")}` : "",
    task.description.trim().slice(0, DESCRIPTION_CHARS),
    task.subtasks.length > 0
      ? `Subtasks: ${task.subtasks.map(({ title }) => title).join("; ")}`
      : "",
  ].filter((part) => part !== "");
  return `title: ${task.title} | text: ${parts.length > 0 ? parts.join("\n") : task.title}`;
}

/** A search, in the form gemini-embedding-2 asks of queries for retrieval. */
function queryDocument(query: string): string {
  return `task: search result | query: ${query}`;
}

function keyOf(model: string, text: string): string {
  return createHash("sha256").update(`${model}\n${EMBEDDING_DIMENSIONS}\n${text}`).digest("hex");
}

/** Open tasks first, then done ones, latest completed first: the order a backlog is embedded in. */
function embeddingOrder(a: Task, b: Task): number {
  const aDone = a.status === "done";
  if (aDone !== (b.status === "done")) return aDone ? 1 : -1;
  return (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt);
}

function dot(a: readonly number[], b: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += (a[i] ?? 0) * (b[i] ?? 0);
  return sum;
}

export function createTaskIndex(
  client: EmbeddingClient,
  { perSearch = EMBED_PER_SEARCH }: TaskIndexOptions = {},
): TaskIndex {
  return {
    async search(userId, tasks, query, signal) {
      await connectDb();
      const stored = await TaskEmbeddingModel.find({ userId }, { key: 1, vector: 1 }).lean();
      const entries = tasks.map((task) => {
        const text = taskDocument(task);
        return { task, text, key: keyOf(client.model, text) };
      });

      // Only a vector of the task's current words, by the current model, is compared.
      const storedById = new Map(stored.map((doc) => [doc._id, doc]));
      const vectorOf = new Map<string, number[]>();
      for (const { task, key } of entries) {
        const doc = storedById.get(task.id);
        if (doc?.key === key) vectorOf.set(task.id, doc.vector);
      }

      const stale = entries
        .filter(({ task }) => !vectorOf.has(task.id))
        .sort((a, b) => embeddingOrder(a.task, b.task))
        .slice(0, perSearch);
      // The query rides along with the tasks, in the same request.
      const vectors = await client.embed(
        [...stale.map(({ text }) => text), queryDocument(query)],
        signal,
      );
      const queryVector = vectors.pop() ?? [];
      const fresh = stale.map((entry, index) => ({ ...entry, vector: vectors[index] ?? [] }));
      for (const { task, vector } of fresh) vectorOf.set(task.id, vector);

      const live = new Set(tasks.map(({ id }) => id));
      const gone = [...storedById.keys()].filter((id) => !live.has(id));
      await Promise.all([
        fresh.length > 0 &&
          TaskEmbeddingModel.bulkWrite(
            fresh.map(({ task, key, vector }) => ({
              replaceOne: {
                filter: { _id: task.id, userId },
                replacement: { _id: task.id, userId, key, vector },
                upsert: true,
              },
            })),
          ),
        gone.length > 0 && TaskEmbeddingModel.deleteMany({ userId, _id: { $in: gone } }),
      ]);

      return tasks
        .flatMap((task) => {
          const vector = vectorOf.get(task.id);
          return vector ? [{ task, score: dot(vector, queryVector) }] : [];
        })
        .sort((a, b) => b.score - a.score);
    },
  };
}
