import { describe, expect, it } from "vitest";
import { userMessage } from "@/lib/domain/chat";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/domain/settings";
import { AiError } from "@/lib/server/ai/api";
import type { GeminiClient, GeminiPrompt } from "@/lib/server/ai/gemini";
import { geminiResponder } from "@/lib/server/chat/gemini-responder";
import { type ChatResponder, ReplyError } from "@/lib/server/chat/responder";
import type { TaskContextRequest } from "@/lib/server/rag/task-context";

const NOW = new Date("2026-12-01T22:30:00.000Z");

/** A client that streams `pieces`, then throws `error` if there is one; it notes each prompt. */
function fakeClient(pieces: string[], error?: unknown) {
  const prompts: GeminiPrompt[] = [];
  const client: GeminiClient = {
    model: "fake",
    async *stream(prompt) {
      prompts.push(prompt);
      yield* pieces;
      if (error !== undefined) throw error;
    },
  };
  return { client, prompts };
}

function responderWith(client: GeminiClient, settings: Partial<Settings> = {}) {
  const asked: string[] = [];
  const taskRequests: TaskContextRequest[] = [];
  const responder = geminiResponder({
    client,
    settingsOf: async (userId) => {
      asked.push(userId);
      return { ...DEFAULT_SETTINGS, ...settings };
    },
    tasksFor: async (request) => {
      taskRequests.push(request);
      return '- "Write the report": To Do, high priority';
    },
    now: () => NOW,
  });
  return { responder, asked, taskRequests };
}

const conversation = [userMessage(crypto.randomUUID(), "Plan my day")];

async function reply(responder: ChatResponder) {
  const text: string[] = [];
  const request = { userId: "ada", conversation };
  for await (const piece of responder(request, AbortSignal.timeout(5_000))) text.push(piece);
  return text;
}

describe("geminiResponder", () => {
  it("streams Gemini's reply, told the time where the person is and their tasks", async () => {
    const { client, prompts } = fakeClient(["Start ", "with the report."]);
    const { responder, asked, taskRequests } = responderWith(client, {
      timeZone: "Asia/Karachi",
      weekStartsOn: 6,
    });
    expect(await reply(responder)).toEqual(["Start ", "with the report."]);

    expect(asked).toEqual(["ada"]);
    expect(taskRequests).toEqual([
      { userId: "ada", conversation, now: NOW, timeZone: "Asia/Karachi", weekStartsOn: 6 },
    ]);
    expect(prompts[0]?.system).toContain(
      '<tasks>\n- "Write the report": To Do, high priority\n</tasks>',
    );
    expect(prompts[0]?.turns).toEqual([{ role: "user", text: "Plan my day" }]);
    expect(prompts[0]?.system).toContain("Wednesday, December 2, 2026 at 3:30 AM");
    expect(prompts[0]?.system).toContain("(Asia/Karachi)");
    expect(prompts[0]?.system).toContain("Their weeks start on Saturday.");
  });

  it("reckons in UTC until a device has reported the person's zone", async () => {
    const { client, prompts } = fakeClient(["Hi"]);
    const { responder, taskRequests } = responderWith(client, { timeZone: null });
    await reply(responder);
    expect(taskRequests[0]?.timeZone).toBe("UTC");
    expect(prompts[0]?.system).toContain("Tuesday, December 1, 2026 at 10:30 PM");
    expect(prompts[0]?.system).toContain("(UTC)");
  });

  it("says how the reply failed: busy, blocked, or broken", async () => {
    const cases = [
      ["unavailable", "unavailable"],
      ["blocked", "blocked"],
      ["refused", "failed"],
      ["bad_response", "failed"],
    ] as const;
    for (const [kind, status] of cases) {
      const { client } = fakeClient(["Half"], new AiError(kind, `Gemini: ${kind}`));
      const failure = reply(responderWith(client).responder);
      await expect(failure).rejects.toBeInstanceOf(ReplyError);
      await expect(failure).rejects.toMatchObject({ status, message: `Gemini: ${kind}` });
    }
  });

  it("lets other errors, such as the caller's abort, through as they are", async () => {
    const { client } = fakeClient([], "stopped");
    await expect(reply(responderWith(client).responder)).rejects.toBe("stopped");
  });
});
