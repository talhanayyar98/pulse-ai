"use client";

import { addDays, addWeeks, format, startOfWeek } from "date-fns";
import { type ReactNode, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { PriorityIcon } from "@/components/task/PriorityIcon";
import { Button } from "@/components/ui/Button";
import { PlusIcon, XIcon } from "@/components/ui/icons";
import { Kbd } from "@/components/ui/Kbd";
import { Segmented } from "@/components/ui/Segmented";
import { OptionalTime } from "@/components/ui/TimeSelect";
import { cn } from "@/lib/cn";
import { useWeekStartsOn } from "@/lib/client/settings";
import { useTaskActions } from "@/lib/client/tasks";
import { type DayKey, dayKey, parseDayKey } from "@/lib/domain/calendar";
import { parseQuickAdd, takeFinishedToken } from "@/lib/domain/quick-add";
import { normalizeLabels, PRIORITIES, PRIORITY_LABEL, type Priority } from "@/lib/domain/task";
import { TASK_STATUS_LABEL } from "@/lib/domain/task-status";
import { formatDue, inputsToDue, suggestedTime } from "@/lib/due-date";
import { useNow } from "@/lib/hooks/use-now";
import { labelTone } from "@/lib/label-tone";
import { useToasts } from "@/lib/stores/toasts";

const PRIORITY_OPTIONS = PRIORITIES.map((priority) => ({
  value: priority,
  label: PRIORITY_LABEL[priority],
  icon: <PriorityIcon priority={priority} className="size-3.5" />,
}));

/**
 * Quick add: a title, with its due date and priority a click away. `#label` and `!priority`
 * still work in the title, and turn into chips once the word is finished.
 * New tasks are due today or later, never on a day gone by.
 */
export function QuickAdd({
  dueOn,
  onClose,
}: Readonly<{ dueOn: DayKey | null; onClose: () => void }>) {
  const now = useNow();
  const weekStartsOn = useWeekStartsOn();
  const actions = useTaskActions();
  const pushToast = useToasts((state) => state.push);
  const hourRef = useRef<HTMLSelectElement>(null);

  const [text, setText] = useState("");
  const [labels, setLabels] = useState<string[]>([]);
  const [priority, setPriority] = useState<Priority>("medium");
  const [date, setDate] = useState(dueOn ?? "");
  const [time, setTime] = useState("");

  // Tokens still in the text (pasted, or the last word) count as much as the chips.
  const parsed = parseQuickAdd(text);
  const allLabels = normalizeLabels([...labels, ...parsed.labels]);
  const chosenPriority = parsed.priority ?? priority;
  const due = date ? inputsToDue(date, time) : null;
  const today = dayKey(now);
  const problem = !due?.dueAt
    ? null
    : date < today
      ? "New tasks can't be due on a day that has passed. Pick today or later."
      : !due.allDay && new Date(due.dueAt) < now
        ? "That time has already passed today. Pick a later one."
        : null;

  const tomorrow = dayKey(addDays(now, 1));
  const nextWeek = dayKey(startOfWeek(addWeeks(now, 1), { weekStartsOn }));
  const presets = [
    { label: "Today", day: today },
    { label: "Tomorrow", day: tomorrow },
    // Late in the week, tomorrow already is next week.
    ...(nextWeek === tomorrow ? [] : [{ label: "Next week", day: nextWeek }]),
  ];

  /** Moves every token left in the text into the chips (before a control takes over). */
  function absorbTokens() {
    if (parsed.labels.length === 0 && !parsed.priority) return;
    setText(parsed.title);
    setLabels(allLabels);
    setPriority(chosenPriority);
  }

  function onTextChange(value: string) {
    const finished = takeFinishedToken(value);
    if (!finished) {
      setText(value);
      return;
    }
    setText(finished.rest);
    const { token } = finished;
    if ("label" in token) setLabels(normalizeLabels([...labels, token.label]));
    else setPriority(token.priority);
  }

  function pickDay(day: string) {
    setDate(day);
    if (!day) setTime("");
  }

  function submit() {
    if (!parsed.title || problem) return;
    actions.create({
      title: parsed.title,
      labels: allLabels,
      priority: chosenPriority,
      ...(due?.dueAt ? { due } : {}),
    });
    const day = due?.dueAt ? parseDayKey(date) : null;
    pushToast({
      title: day ? `Added for ${format(day, "EEE d MMM")}` : `Added to ${TASK_STATUS_LABEL.todo}`,
      tone: "success",
    });
    onClose();
  }

  const summary = [
    due?.dueAt ? `Due ${formatDue(due, now) ?? ""}` : "No due date",
    `${PRIORITY_LABEL[chosenPriority]} priority`,
    ...allLabels.map((label) => `#${label}`),
  ].join(" · ");

  return (
    <form
      className="overflow-hidden rounded-2xl"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex items-center gap-3 px-4">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-cta text-on-brand shadow-cta">
          <PlusIcon className="size-4" strokeWidth={2.25} />
        </span>
        <input
          data-autofocus
          aria-label="New task"
          autoComplete="off"
          placeholder={
            dueOn
              ? `What needs doing on ${format(parseDayKey(dueOn) ?? now, "EEEE d MMMM")}?`
              : "What needs doing?"
          }
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          onBlur={absorbTokens}
          className="h-16 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-fg-muted"
        />
        <Kbd className="text-fg-muted">esc</Kbd>
      </div>

      {allLabels.length > 0 && (
        <ul aria-label="Labels" className="-mt-1 flex flex-wrap gap-1.5 pr-4 pb-3 pl-14">
          {allLabels.map((label) => (
            <li
              key={label}
              className={cn(
                "flex h-6 animate-fade-up items-center gap-0.5 rounded-md pr-0.5 pl-2 text-xs font-medium",
                labelTone(label).chip,
              )}
            >
              {label}
              {labels.includes(label) ? (
                <button
                  type="button"
                  aria-label={`Remove the label ${label}`}
                  onClick={() => setLabels(labels.filter((candidate) => candidate !== label))}
                  className="grid size-5 place-items-center rounded transition-colors hover:bg-fg/10"
                >
                  <XIcon className="size-3" />
                </button>
              ) : (
                <span className="w-1.5" />
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-col gap-3 border-t border-line bg-canvas/50 px-4 py-3.5">
        <Field label="Due">
          <div role="group" aria-label="Due date shortcuts" className="flex flex-wrap gap-1.5">
            {presets.map((preset) => {
              const active = date === preset.day;
              return (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={active}
                  title={format(parseDayKey(preset.day) ?? now, "EEEE d MMMM")}
                  onClick={() => pickDay(active ? "" : preset.day)}
                  className={cn(
                    "h-8.5 rounded-full border px-3 text-xs font-medium transition-[background-color,border-color,color,scale] duration-150 active:scale-95",
                    active
                      ? "border-brand/35 bg-brand/10 text-brand-text"
                      : "border-line-strong bg-surface text-fg-secondary hover:border-fg/30 hover:text-fg",
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <span className="flex items-center gap-0.5">
            <input
              type="date"
              aria-label="Due date"
              min={today}
              value={date}
              onChange={(event) => pickDay(event.target.value)}
              className="field tabular-nums"
            />
            {date && (
              <button
                type="button"
                aria-label="Clear due date"
                title="No due date"
                onClick={() => pickDay("")}
                className="grid size-7 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-fg/6 hover:text-fg"
              >
                <XIcon className="size-4" />
              </button>
            )}
          </span>
          {date && (
            <OptionalTime
              label="Due time"
              value={time}
              hourRef={hourRef}
              onAdd={() => {
                flushSync(() => setTime(suggestedTime(date, now)));
                hourRef.current?.focus();
              }}
              onChange={setTime}
              onRemove={() => setTime("")}
            />
          )}
        </Field>
        <Field label="Priority">
          <Segmented
            label="Priority"
            value={chosenPriority}
            options={PRIORITY_OPTIONS}
            onChange={setPriority}
          />
        </Field>
        {problem && (
          <p role="alert" className="text-xs font-medium text-danger sm:pl-[4.625rem]">
            {problem}
          </p>
        )}
      </div>

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2.5">
        <p className="min-w-0 flex-1 text-xs text-fg-muted">
          {parsed.title ? (
            <>
              Into {TASK_STATUS_LABEL.todo}:{" "}
              <span className="font-medium text-fg-secondary">{summary}</span>
            </>
          ) : (
            <span className="font-mono text-[11px]">
              Type <span className="text-info">#label</span> or{" "}
              <span className="text-warning">!high</span> in the title
            </span>
          )}
        </p>
        <Button type="submit" variant="primary" size="sm" disabled={!parsed.title || !!problem}>
          Add task
          <Kbd>↵</Kbd>
        </Button>
      </footer>
    </form>
  );
}

function Field({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 sm:flex-nowrap sm:items-start">
      {/* Level with the first row of controls when they wrap onto a second. */}
      <span className="w-full shrink-0 text-xs font-medium text-fg-secondary sm:w-16 sm:pt-2">
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
