import { afterEach, describe, expect, it, vi } from "vitest";
import { type ChatMessage, userMessage } from "@/lib/domain/chat";
import { createTask, type Task } from "@/lib/domain/task";
import { AiError } from "@/lib/server/ai/api";
import { searchText, taskContext } from "@/lib/server/rag/task-context";
import type { RankedTask, TaskIndex } from "@/lib/server/rag/task-index";

const NOW = new Date("2026-12-02T10:00:00.000Z");
const CREATED = new Date("2026-09-01T09:00:00.000Z");

function task(title: string, patch: Partial<Task> = {}): Task {
  const created = createTask({ title }, { id: crypto.randomUUID(), order: "a0", now: CREATED });
  return { ...created, ...patch };
}

function said(text: string): ChatMessage {
  return userMessage(crypto.randomUUID(), text);
}

function replied(text: string): ChatMessage {
  return { ...said(text), role: "assistant", status: "complete", replyTo: crypto.randomUUID() };
}

const dentist = task("Book the dentist");
const taxes = task("File taxes", { status: "done", completedAt: "2026-10-01T16:00:00.000Z" });
const passport = task("Renew passport", {
  status: "done",
  completedAt: "2026-09-20T16:00:00.000Z",
});

/** An index that ranks with `rank`, noting each search. */
function fakeIndex(rank: (tasks: readonly Task[]) => Promise<RankedTask[]>) {
  const searches: { userId: string; tasks: readonly Task[]; query: string }[] = [];
  const index: TaskIndex = {
    async search(userId, tasks, query) {
      searches.push({ userId, tasks, query });
      return rank(tasks);
    },
  };
  return { index, searches };
}

function request(conversation: ChatMessage[] = [said("When did I file my taxes?")]) {
  return {
    userId: "ada",
    conversation,
    now: NOW,
    timeZone: "Europe/London",
    weekStartsOn: 1 as const,
  };
}

afterEach(() => vi.restoreAllMocks());

describe("searchText", () => {
  it("is the person's last two messages, so a follow-up keeps its subject", () => {
    const conversation = [
      said("Hi"),
      replied("Hello!"),
      said(" What about taxes? "),
      replied("…"),
      said("And the passport?"),
    ];
    expect(searchText(conversation)).toBe("What about taxes?\nAnd the passport?");
    expect(searchText([said("x".repeat(3_000))])).toHaveLength(2_000);
  });
});

describe("taskContext", () => {
  it("doesn't search when every task is listed already", async () => {
    const { index, searches } = fakeIndex(async () => []);
    const context = taskContext({ index, tasksOf: async () => [dentist] });
    const text = await context(request(), AbortSignal.timeout(5_000));
    expect(text).toContain('- "Book the dentist"');
    expect(searches).toEqual([]);
  });

  it("searches all the person's tasks, and adds the matches the digest left out", async () => {
    const tasks = [dentist, taxes, passport];
    const { index, searches } = fakeIndex(async () => [
      { task: dentist, score: 0.9 },
      { task: taxes, score: 0.8 },
      { task: passport, score: 0.1 },
    ]);
    const asked: string[] = [];
    const context = taskContext({
      index,
      tasksOf: async (userId) => {
        asked.push(userId);
        return tasks;
      },
    });
    const conversation = [said("Hi"), replied("Hello!"), said("When did I file my taxes?")];
    const text = await context(request(conversation), AbortSignal.timeout(5_000));

    expect(asked).toEqual(["ada"]);
    expect(searches).toEqual([{ userId: "ada", tasks, query: "Hi\nWhen did I file my taxes?" }]);
    const found = text.slice(text.indexOf("Also not listed"));
    // The dentist is listed already, so the search adds the older tasks, best match first.
    expect(found).toContain(
      'found these, best match first (not all may be relevant):\n- "File taxes": Done, completed Thu, Oct 1\n- "Renew passport"',
    );
    expect(found).not.toContain("dentist");
  });

  it("goes on without the search when Gemini can't embed, and says so", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { index } = fakeIndex(async () => {
      throw new AiError("unavailable", "Gemini answered 429");
    });
    const context = taskContext({ index, tasksOf: async () => [dentist, taxes] });
    const text = await context(request(), AbortSignal.timeout(5_000));
    expect(text).toContain('- "Book the dentist"');
    expect(text).toContain("Searching them didn't work this time");
    expect(warn).toHaveBeenCalledWith("[chat] task search unavailable: Gemini answered 429");
  });

  it("stops with the caller's reason when the reply is stopped mid-search", async () => {
    const controller = new AbortController();
    const { index } = fakeIndex(async () => {
      controller.abort("stopped");
      throw new Error("The request was aborted");
    });
    const context = taskContext({ index, tasksOf: async () => [dentist, taxes] });
    await expect(context(request(), controller.signal)).rejects.toBe("stopped");
  });
});
