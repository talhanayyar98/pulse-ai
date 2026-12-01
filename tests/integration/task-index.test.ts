import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connectDb } from "@/lib/db/connect";
import { TaskEmbeddingModel } from "@/lib/db/models/task-embedding";
import { applyTaskPatch, createTask, type Task } from "@/lib/domain/task";
import { EMBEDDING_DIMENSIONS, type EmbeddingClient } from "@/lib/server/ai/embeddings";
import { createTaskIndex } from "@/lib/server/rag/task-index";

const alice = "user-alice";
const bob = "user-bob";
const t0 = new Date("2026-12-01T09:00:00.000Z");
const later = new Date("2026-12-01T10:00:00.000Z");

/** Words that every embedded text has (the forms gemini-embedding-2 asks for), left out. */
const FORM_WORDS = new Set(["title", "text", "task", "search", "result", "query", "labels"]);

/** A stand-in for Gemini: one dimension per word, so texts sharing words are alike. */
function bagOfWords(text: string): number[] {
  const vector = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0);
  for (const word of text.toLowerCase().match(/[a-z]+/g) ?? []) {
    if (FORM_WORDS.has(word)) continue;
    let hash = 7;
    for (const char of word) hash = (hash * 31 + char.charCodeAt(0)) % EMBEDDING_DIMENSIONS;
    vector[hash] = (vector[hash] ?? 0) + 1;
  }
  const length = Math.hypot(...vector) || 1;
  return vector.map((value) => value / length);
}

function fakeClient(model = "fake-embedding") {
  const calls: string[][] = [];
  const client: EmbeddingClient = {
    model,
    async embed(texts) {
      calls.push([...texts]);
      return texts.map(bagOfWords);
    },
  };
  return { client, calls };
}

function newTask(title: string, patch: Partial<Task> = {}): Task {
  return { ...createTask({ title }, { id: crypto.randomUUID(), order: "a0", now: t0 }), ...patch };
}

const signal = () => AbortSignal.timeout(5_000);
const titles = (ranked: { task: Task }[]) => ranked.map(({ task }) => task.title);

beforeAll(async () => {
  await connectDb();
  await TaskEmbeddingModel.init();
});

beforeEach(async () => {
  await TaskEmbeddingModel.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe("task index", () => {
  const dentist = newTask("Book the dentist appointment", { labels: ["health"] });
  const taxes = newTask("File the tax return", { description: "Receipts are in the drawer" });
  const garden = newTask("Mow the garden", {
    subtasks: [{ id: crypto.randomUUID(), title: "Fix the mower", done: false }],
  });

  it("embeds new tasks along with the query, keeps them, and ranks by meaning", async () => {
    const { client, calls } = fakeClient();
    const index = createTaskIndex(client);
    const ranked = await index.search(
      alice,
      [dentist, taxes, garden],
      "dentist appointment",
      signal(),
    );

    expect(titles(ranked)[0]).toBe("Book the dentist appointment");
    expect(ranked).toHaveLength(3);
    expect(calls).toEqual([
      [
        "title: Book the dentist appointment | text: Labels: health",
        "title: File the tax return | text: Receipts are in the drawer",
        "title: Mow the garden | text: Subtasks: Fix the mower",
        "task: search result | query: dentist appointment",
      ],
    ]);
    const stored = await TaskEmbeddingModel.find({}).lean();
    expect(stored.map(({ _id }) => _id).sort()).toEqual([dentist.id, taxes.id, garden.id].sort());
    expect(
      stored.every(
        ({ userId, vector }) => userId === alice && vector.length === EMBEDDING_DIMENSIONS,
      ),
    ).toBe(true);
  });

  it("embeds a task again only when its words change, not its status or dates", async () => {
    const { client, calls } = fakeClient();
    const index = createTaskIndex(client);
    await index.search(alice, [dentist, taxes], "taxes", signal());

    const moved = applyTaskPatch(
      dentist,
      { status: "done", dueAt: "2026-12-03T09:00:00.000Z" },
      later,
    );
    const renamed = applyTaskPatch(taxes, { title: "File the VAT return" }, later);
    const ranked = await index.search(alice, [moved, renamed], "VAT", signal());

    expect(calls[1]).toEqual([
      "title: File the VAT return | text: Receipts are in the drawer",
      "task: search result | query: VAT",
    ]);
    expect(titles(ranked)[0]).toBe("File the VAT return");
    expect(ranked[0]?.task).toBe(renamed);
  });

  it("forgets the embeddings of tasks that are gone, and leaves other people's alone", async () => {
    const { client } = fakeClient();
    const index = createTaskIndex(client);
    const bobs = newTask("Bob's dentist");
    await index.search(bob, [bobs], "dentist", signal());
    await index.search(alice, [dentist, taxes], "dentist", signal());

    const ranked = await index.search(alice, [taxes], "dentist", signal());
    expect(titles(ranked)).toEqual(["File the tax return"]);
    const left = await TaskEmbeddingModel.find({}, { userId: 1 }).lean();
    expect(left.map(({ _id, userId }) => [_id, userId]).sort()).toEqual(
      [
        [taxes.id, alice],
        [bobs.id, bob],
      ].sort(),
    );
  });

  it("catches up on a long history a few tasks at a time, open tasks first", async () => {
    const { client, calls } = fakeClient();
    const index = createTaskIndex(client, { perSearch: 2 });
    const old = newTask("Old report", { status: "done", completedAt: "2026-01-01T09:00:00.000Z" });
    const recent = newTask("Recent report", {
      status: "done",
      completedAt: "2026-11-01T09:00:00.000Z",
    });
    const open = newTask("Open report");
    const tasks = [old, recent, open];

    expect(titles(await index.search(alice, tasks, "report", signal()))).toHaveLength(2);
    expect(calls[0]?.slice(0, 2)).toEqual([
      "title: Open report | text: Open report",
      "title: Recent report | text: Recent report",
    ]);
    expect(titles(await index.search(alice, tasks, "report", signal()))).toHaveLength(3);
    expect(calls[1]?.[0]).toBe("title: Old report | text: Old report");
  });

  it("embeds everything again with another model", async () => {
    await createTaskIndex(fakeClient("model-a").client).search(alice, [dentist], "x", signal());
    const { client, calls } = fakeClient("model-b");
    await createTaskIndex(client).search(alice, [dentist], "x", signal());
    expect(calls[0]).toHaveLength(2);
  });
});
