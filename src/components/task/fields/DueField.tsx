"use client";

import { useRef } from "react";
import { flushSync } from "react-dom";
import { XIcon } from "@/components/ui/icons";
import { OptionalTime } from "@/components/ui/TimeSelect";
import type { Task } from "@/lib/domain/task";
import { dueToInputs, inputsToDue, suggestedTime } from "@/lib/due-date";
import { useDraft } from "@/lib/hooks/use-draft";
import { useNow } from "@/lib/hooks/use-now";

type Due = Pick<Task, "dueAt" | "allDay">;
type Inputs = { date: string; time: string };

const sameInputs = (a: Inputs, b: Inputs) => a.date === b.date && a.time === b.time;

/**
 * A native date picker (great on macOS and mobile) and an optional 12-hour time. Saved when
 * focus leaves the pair, not on every change: native date inputs emit partial values while a
 * year is typed, and saving the date alone would echo back and reset a time still being set.
 */
export function DueField({ due, onCommit }: Readonly<{ due: Due; onCommit: (due: Due) => void }>) {
  const now = useNow();
  const hourRef = useRef<HTMLSelectElement>(null);
  const commit = (next: Inputs) => onCommit(inputsToDue(next.date, next.time));
  const { draft, setDraft, flush } = useDraft(dueToInputs(due), commit, sameInputs);

  return (
    <div
      className="flex flex-wrap items-center gap-x-3 gap-y-2"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) flush();
      }}
    >
      {/* Each × sits next to what it clears. */}
      <span className="flex items-center gap-0.5">
        <input
          type="date"
          aria-label="Due date"
          value={draft.date}
          onChange={(event) => setDraft({ ...draft, date: event.target.value })}
          className="field tabular-nums"
        />
        {draft.date && (
          <button
            type="button"
            aria-label="Clear due date"
            title="Clear due date"
            onClick={() => {
              setDraft({ date: "", time: "" });
              onCommit({ dueAt: null, allDay: false });
            }}
            className="grid size-7 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-fg/6 hover:text-fg"
          >
            <XIcon className="size-4" />
          </button>
        )}
      </span>
      {draft.date && (
        <OptionalTime
          label="Due time"
          value={draft.time}
          hourRef={hourRef}
          onAdd={() => {
            // The button is replaced by the picker: move focus into it, inside this field.
            flushSync(() => setDraft({ ...draft, time: suggestedTime(draft.date, now) }));
            hourRef.current?.focus();
          }}
          onChange={(time) => setDraft({ ...draft, time })}
          onRemove={() => {
            // Its button disappears with the picker, so save now rather than on blur.
            const next = { ...draft, time: "" };
            setDraft(next);
            commit(next);
          }}
        />
      )}
    </div>
  );
}
