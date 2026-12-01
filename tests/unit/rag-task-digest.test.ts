import { describe, expect, it } from "vitest";
import type { WeekStartsOn } from "@/lib/domain/settings";
import { createTask, type Task } from "@/lib/domain/task";
import {
  DIGEST_CHARS,
  describeTask,
  FOUND_LIMIT,
  planDigest,
  writeDigest,
} from "@/lib/server/rag/task-digest";

/** Wednesday, December 2, 2026, 10:00 AM in London. */
const NOW = new Date("2026-12-02T10:00:00.000Z");
const CREATED = new Date("2026-11-01T09:00:00.000Z");

function task(title: string, patch: Partial<Task> = {}): Task {
  const created = createTask({ title }, { id: crypto.randomUUID(), order: "a0", now: CREATED });
  return { ...created, ...patch };
}

function contextIn(timeZone = "Europe/London", weekStartsOn: WeekStartsOn = 1) {
  return { now: NOW, timeZone, weekStartsOn };
}

const subtask = (title: string, done = false) => ({ id: crypto.randomUUID(), title, done });

function sampleTasks(): Task[] {
  return [
    task("Pay rent", {
      priority: "high",
      dueAt: "2026-12-01T17:00:00.000Z",
      labels: ["home", "bills"],
      recurrence: { freq: "monthly", interval: 1, byMonthDay: [1] },
    }),
    task("Call the bank", { dueAt: "2026-11-30T00:00:00.000Z", allDay: true }),
    task("Stand-up notes", { dueAt: "2026-12-02T09:00:00.000Z" }),
    task("Review PR", {
      status: "in_progress",
      dueAt: "2026-12-02T15:00:00.000Z",
      description: "Check   the\n\nmigration first.",
      subtasks: [subtask("Read diff", true), subtask("Run tests")],
    }),
    task("Water plants", { dueAt: "2026-12-02T00:00:00.000Z", allDay: true, priority: "low" }),
    task("Dentist", { dueAt: "2026-12-04T14:30:00.000Z" }),
    task("Quarterly report", {
      dueAt: "2026-12-08T00:00:00.000Z",
      allDay: true,
      priority: "urgent",
    }),
    task("Renew passport", { dueAt: "2027-01-15T00:00:00.000Z", allDay: true }),
    task("Learn Rust", { status: "backlog" }),
    task("Plan offsite", { status: "in_progress", priority: "high" }),
    task("Ship slides", {
      status: "done",
      completedAt: "2026-11-30T16:00:00.000Z",
      dueAt: "2026-11-30T17:00:00.000Z",
      description: "Not shown once done",
    }),
    task("File taxes", { status: "done", completedAt: "2026-10-01T16:00:00.000Z" }),
  ];
}

describe("planDigest and writeDigest", () => {
  it("counts every task, groups the open ones by when they're due, and lists recent work", () => {
    const tasks = sampleTasks();
    const context = contextIn();
    const plan = planDigest(tasks, context);
    const taxes = tasks.filter(({ title }) => title === "File taxes");
    expect(plan.unseen).toEqual(taxes);

    expect(writeDigest(plan, taxes, context)).toBe(
      [
        "Counts (complete): 1 in Backlog, 7 in To Do, 2 in In Progress, 2 in Done. 3 overdue, 2 still due today.",
        [
          "Overdue:",
          '- "Call the bank": To Do, medium priority, due Mon, Nov 30',
          '- "Pay rent": To Do, high priority, due Tue, Dec 1 at 5:00 PM, repeats every month on the 1st, labels: home, bills',
          '- "Stand-up notes": To Do, medium priority, due Wed, Dec 2 at 9:00 AM',
        ].join("\n"),
        [
          "Due today (Wed, Dec 2):",
          '- "Review PR": In Progress, medium priority, due Wed, Dec 2 at 3:00 PM, 1 of 2 subtasks done (left: Run tests)',
          "  Notes: Check the migration first.",
          '- "Water plants": To Do, low priority, due Wed, Dec 2',
        ].join("\n"),
        [
          "Due later this week (to Sun, Dec 6):",
          '- "Dentist": To Do, medium priority, due Fri, Dec 4 at 2:30 PM',
        ].join("\n"),
        [
          "Due next week (Mon, Dec 7 to Sun, Dec 13):",
          '- "Quarterly report": To Do, urgent priority, due Tue, Dec 8',
        ].join("\n"),
        ["Due later:", '- "Renew passport": To Do, medium priority, due Fri, Jan 15, 2027'].join(
          "\n",
        ),
        [
          "No due date:",
          '- "Plan offsite": In Progress, high priority',
          '- "Learn Rust": Backlog, medium priority',
        ].join("\n"),
        [
          "Completed in the last 14 days, latest first:",
          '- "Ship slides": Done, completed Mon, Nov 30',
        ].join("\n"),
        [
          "Also not listed: 1 other task, completed earlier or left out for space. A search of " +
            "them for the latest message found these, best match first (not all may be relevant):",
          '- "File taxes": Done, completed Thu, Oct 1',
        ].join("\n"),
      ].join("\n\n"),
    );
  });

  it("works out today and the weeks in the person's zone, from their first day of the week", () => {
    // 1:00 AM on Thursday in Karachi, though still Wednesday in London.
    const lateNight = task("Night shift", { dueAt: "2026-12-02T20:00:00.000Z" });
    const sunday = task("Sunday run", { dueAt: "2026-12-06T09:00:00.000Z" });

    const karachi = writeDigest(
      planDigest([lateNight], contextIn("Asia/Karachi")),
      [],
      contextIn(),
    );
    expect(karachi).toContain(
      'Due later this week (to Sun, Dec 6):\n- "Night shift": To Do, medium priority, due Thu, Dec 3 at 1:00 AM',
    );
    const london = writeDigest(planDigest([lateNight], contextIn()), [], contextIn());
    expect(london).toContain('Due today (Wed, Dec 2):\n- "Night shift"');

    const sundayStart = contextIn("Europe/London", 0);
    expect(writeDigest(planDigest([sunday], sundayStart), [], sundayStart)).toContain(
      'Due next week (Sun, Dec 6 to Sat, Dec 12):\n- "Sunday run"',
    );
  });

  it("names up to five unticked subtasks, and leaves notes out of done tasks", () => {
    const busy = task("Move house", {
      subtasks: ["Boxes", "Van", "Keys", "Meter", "Post", "Internet"].map((title) =>
        subtask(title),
      ),
      description: "x".repeat(300),
    });
    const line = describeTask(busy, contextIn());
    expect(line).toContain("0 of 6 subtasks done (left: Boxes; Van; Keys; Meter; Post; …)");
    expect(line).toContain(`  Notes: ${"x".repeat(200)}…`);

    const finished = task("Move house", {
      status: "done",
      completedAt: "2026-12-01T12:00:00.000Z",
      subtasks: [subtask("Boxes", true)],
      description: "Long notes",
    });
    expect(describeTask(finished, contextIn())).toBe(
      '- "Move house": Done, completed Tue, Dec 1, 1 of 1 subtask done',
    );
  });

  it("cuts a long list short, saying how many more, and leaves room for a search", () => {
    const many = Array.from({ length: 300 }, (_, index) =>
      task(`Idea ${index}`, { status: "backlog", description: "Some thoughts. ".repeat(10) }),
    );
    const urgent = task("Fix the outage", {
      priority: "urgent",
      dueAt: "2026-12-02T12:00:00.000Z",
    });
    const context = contextIn();
    const plan = planDigest([...many, urgent], context);

    const text = writeDigest(plan, [], context);
    expect(text).toContain('Due today (Wed, Dec 2):\n- "Fix the outage"');
    const listed = 300 - plan.unseen.length;
    expect(text).toContain(`- …and ${plan.unseen.length} more, not listed`);
    expect(listed).toBeGreaterThan(10);
    expect(text.length).toBeLessThan(DIGEST_CHARS);

    const found = writeDigest(plan, plan.unseen.slice(0, 20), context);
    const added = found.slice(text.length).match(/^- "Idea/gm) ?? [];
    expect(added).toHaveLength(FOUND_LIMIT);
    expect(found.length).toBeLessThanOrEqual(DIGEST_CHARS + 200);
  });

  it("says when the search didn't work, and when nothing matched", () => {
    const context = contextIn();
    const plan = planDigest(sampleTasks(), context);
    expect(writeDigest(plan, "unavailable", context)).toContain(
      "Also not listed: 1 other task, completed earlier or left out for space. Searching them " +
        "didn't work this time, so if the answer may be among them, say you couldn't check.",
    );
    expect(writeDigest(plan, [], context)).toContain(
      "A search of them found nothing for the latest message.",
    );
  });

  it("says so when there are no tasks", () => {
    const plan = planDigest([], contextIn());
    expect(plan.unseen).toEqual([]);
    expect(writeDigest(plan, [], contextIn())).toBe("They have no tasks yet.");
  });
});
