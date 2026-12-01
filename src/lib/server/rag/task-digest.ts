import { tz } from "@date-fns/tz";
import { addWeeks, endOfWeek, format, isSameDay, isSameYear, startOfWeek, subDays } from "date-fns";
import { CLOCK } from "@/lib/clock";
import { deadline } from "@/lib/domain/filters";
import { compareOrder } from "@/lib/domain/ordering";
import type { WeekStartsOn } from "@/lib/domain/settings";
import { PRIORITIES, type Task } from "@/lib/domain/task";
import { TASK_STATUSES, TASK_STATUS_LABEL, type TaskStatus } from "@/lib/domain/task-status";
import { describeRecurrence } from "@/lib/recurrence-label";

/*
 * The person's tasks as the assistant reads them: exact counts, then the open tasks grouped by
 * when they're due (worked out here, in the person's zone, so the model never does date sums),
 * then what they completed lately, all within a budget. Whatever doesn't fit is left to a search
 * for the message being answered.
 */

/** The most of the prompt the tasks take, in characters (very roughly four to a token). */
export const DIGEST_CHARS = 16_000;

/** Kept back for what a search finds, when not every task fits. */
const FOUND_CHARS = 4_000;

/** The most tasks a search adds. */
export const FOUND_LIMIT = 8;

/** Tasks completed this many days ago or less are listed; older ones are left to the search. */
const RECENT_DONE_DAYS = 14;

/** The most of a description shown. */
const NOTES_CHARS = 200;

/** The most unticked subtasks named. */
const SUBTASKS_NAMED = 5;

export interface DigestContext {
  now: Date;
  /** An IANA zone, such as "Europe/London". */
  timeZone: string;
  weekStartsOn: WeekStartsOn;
}

export interface DigestPlan {
  /** The digest so far: counts, then each group of tasks. */
  sections: string[];
  /** The tasks it leaves out, for a search to pick from. */
  unseen: Task[];
}

interface Group {
  title: string;
  tasks: Task[];
}

type Due = "overdue" | "today" | "week" | "next_week" | "later" | "none";

const PRIORITY_RANK = new Map(PRIORITIES.map((priority, index) => [priority, index]));
const STATUS_RANK: Record<TaskStatus, number> = { in_progress: 0, todo: 1, backlog: 2, done: 3 };

const byPriority = (a: Task, b: Task) =>
  (PRIORITY_RANK.get(b.priority) ?? 0) - (PRIORITY_RANK.get(a.priority) ?? 0);

function plural(count: number, one: string): string {
  return `${count} ${one}${count === 1 ? "" : "s"}`;
}

/** "Wed, Dec 2", or "Wed, Dec 2, 2027" outside this year. */
function dayLabel(at: Date, { now, timeZone }: DigestContext): string {
  const options = { in: tz(timeZone) };
  return format(at, isSameYear(at, now, options) ? "EEE, MMM d" : "EEE, MMM d, yyyy", options);
}

function dueLabel(task: Task, context: DigestContext): string {
  if (!task.dueAt) return "";
  const due = new Date(task.dueAt);
  const time = task.allDay ? "" : ` at ${format(due, CLOCK, { in: tz(context.timeZone) })}`;
  return `${dayLabel(due, context)}${time}`;
}

function dueOf(task: Task, { now, timeZone, weekStartsOn }: DigestContext): Due {
  const end = deadline(task, timeZone);
  if (!task.dueAt || !end) return "none";
  if (end < now) return "overdue";
  const zone = { in: tz(timeZone) };
  const week = { ...zone, weekStartsOn };
  const due = new Date(task.dueAt);
  if (isSameDay(due, now, zone)) return "today";
  if (due <= endOfWeek(now, week)) return "week";
  if (due <= endOfWeek(addWeeks(now, 1, zone), week)) return "next_week";
  return "later";
}

/** One task on a line or two: what it is, where it stands, and its notes. */
export function describeTask(task: Task, context: DigestContext): string {
  const done = task.status === "done";
  const facts: string[] = [TASK_STATUS_LABEL[task.status]];
  if (done) {
    if (task.completedAt) facts.push(`completed ${dayLabel(new Date(task.completedAt), context)}`);
  } else {
    facts.push(`${task.priority} priority`);
    if (task.dueAt) facts.push(`due ${dueLabel(task, context)}`);
  }
  if (task.recurrence) {
    const rule = describeRecurrence(task.recurrence, context.weekStartsOn);
    facts.push(`repeats ${rule.charAt(0).toLowerCase()}${rule.slice(1)}`);
  }
  if (task.labels.length > 0) facts.push(`labels: ${task.labels.join(", ")}`);
  if (task.subtasks.length > 0) {
    const left = task.subtasks.filter(({ done }) => !done).map(({ title }) => title);
    const named = left.slice(0, SUBTASKS_NAMED).join("; ");
    const more = left.length > SUBTASKS_NAMED ? "; …" : "";
    const leftNote = left.length > 0 && !done ? ` (left: ${named}${more})` : "";
    facts.push(
      `${task.subtasks.length - left.length} of ${plural(task.subtasks.length, "subtask")} done${leftNote}`,
    );
  }
  const line = `- "${task.title}": ${facts.join(", ")}`;

  const notes = task.description.replace(/\s+/g, " ").trim();
  if (notes === "" || done) return line;
  const clipped = notes.length > NOTES_CHARS ? `${notes.slice(0, NOTES_CHARS).trimEnd()}…` : notes;
  return `${line}\n  Notes: ${clipped}`;
}

function countsLine(tasks: readonly Task[], dues: ReadonlyMap<Task, Due>): string {
  const counts = TASK_STATUSES.map(
    (status) =>
      `${tasks.filter((task) => task.status === status).length} in ${TASK_STATUS_LABEL[status]}`,
  );
  const open = tasks.filter((task) => task.status !== "done");
  const overdue = open.filter((task) => dues.get(task) === "overdue").length;
  const today = open.filter((task) => dues.get(task) === "today").length;
  return `Counts (complete): ${counts.join(", ")}. ${overdue} overdue, ${today} still due today.`;
}

function groupsOf(
  tasks: readonly Task[],
  dues: ReadonlyMap<Task, Due>,
  context: DigestContext,
): Group[] {
  const { now, timeZone, weekStartsOn } = context;
  const zone = { in: tz(timeZone) };
  const week = { ...zone, weekStartsOn };
  const open = tasks.filter((task) => task.status !== "done");
  const due = (kind: Due) =>
    open
      .filter((task) => dues.get(task) === kind)
      .sort(
        (a, b) =>
          (deadline(a, timeZone)?.getTime() ?? 0) - (deadline(b, timeZone)?.getTime() ?? 0) ||
          byPriority(a, b) ||
          compareOrder(a, b),
      );
  const nextWeek = addWeeks(now, 1, zone);
  const recentSince = subDays(now, RECENT_DONE_DAYS).toISOString();

  return [
    { title: "Overdue", tasks: due("overdue") },
    { title: `Due today (${dayLabel(now, context)})`, tasks: due("today") },
    {
      title: `Due later this week (to ${dayLabel(endOfWeek(now, week), context)})`,
      tasks: due("week"),
    },
    {
      title:
        `Due next week (${dayLabel(startOfWeek(nextWeek, week), context)} to ` +
        `${dayLabel(endOfWeek(nextWeek, week), context)})`,
      tasks: due("next_week"),
    },
    { title: "Due later", tasks: due("later") },
    {
      title: "No due date",
      tasks: open
        .filter((task) => dues.get(task) === "none")
        .sort(
          (a, b) =>
            STATUS_RANK[a.status] - STATUS_RANK[b.status] || byPriority(a, b) || compareOrder(a, b),
        ),
    },
    {
      title: `Completed in the last ${RECENT_DONE_DAYS} days, latest first`,
      tasks: tasks
        .filter((task) => task.status === "done" && (task.completedAt ?? "") >= recentSince)
        .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")),
    },
  ];
}

/**
 * Lists the groups' tasks in order until `budget` characters are used; a group cut short ends
 * with how many more it has.
 */
function fill(groups: readonly Group[], budget: number, context: DigestContext) {
  const sections: string[] = [];
  const shown = new Set<string>();
  let used = 0;
  let full = false;
  for (const { title, tasks } of groups) {
    if (tasks.length === 0) continue;
    const lines = [`${title}:`];
    used += title.length + 2;
    for (const task of tasks) {
      const line = describeTask(task, context);
      if (full || used + line.length + 1 > budget) {
        full = true;
        break;
      }
      lines.push(line);
      used += line.length + 1;
      shown.add(task.id);
    }
    const rest = tasks.length - (lines.length - 1);
    if (rest > 0) lines.push(`- …and ${rest} more, not listed`);
    sections.push(lines.join("\n"));
  }
  return { sections, shown };
}

/**
 * What the digest shows of `tasks` (the person's, deleted ones left out). When they don't all
 * fit, it keeps FOUND_CHARS back for a search to fill.
 */
export function planDigest(tasks: readonly Task[], context: DigestContext): DigestPlan {
  if (tasks.length === 0) return { sections: ["They have no tasks yet."], unseen: [] };
  const dues = new Map(tasks.map((task) => [task, dueOf(task, context)]));
  const groups = groupsOf(tasks, dues, context);
  const counts = countsLine(tasks, dues);

  const whole = fill(groups, DIGEST_CHARS, context);
  const fits = whole.shown.size === tasks.length;
  const { sections, shown } = fits ? whole : fill(groups, DIGEST_CHARS - FOUND_CHARS, context);
  return {
    sections: [counts, ...sections],
    unseen: tasks.filter((task) => !shown.has(task.id)),
  };
}

/**
 * The digest's text: the plan, then the tasks a search found among the unseen ones (best
 * first), or a note that the search didn't work ("unavailable").
 */
export function writeDigest(
  { sections, unseen }: DigestPlan,
  found: readonly Task[] | "unavailable",
  context: DigestContext,
): string {
  if (unseen.length === 0) return sections.join("\n\n");
  const others = `Also not listed: ${plural(unseen.length, "other task")}, completed earlier or left out for space.`;
  if (found === "unavailable") {
    return [
      ...sections,
      `${others} Searching them didn't work this time, so if the answer may be among them, ` +
        "say you couldn't check.",
    ].join("\n\n");
  }

  const lines: string[] = [];
  let used = 0;
  for (const task of found.slice(0, FOUND_LIMIT)) {
    const line = describeTask(task, context);
    if (used + line.length + 1 > FOUND_CHARS) break;
    lines.push(line);
    used += line.length + 1;
  }
  const result =
    lines.length > 0
      ? `A search of them for the latest message found these, best match first (not all may ` +
        `be relevant):\n${lines.join("\n")}`
      : "A search of them found nothing for the latest message.";
  return [...sections, `${others} ${result}`].join("\n\n");
}
