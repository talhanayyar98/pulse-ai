"use client";

import {
  addMonths,
  format,
  isBefore,
  isSameDay,
  isSameMonth,
  startOfDay,
  startOfMonth,
} from "date-fns";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CalendarDnd } from "@/components/calendar/CalendarDnd";
import { CalendarToolbar } from "@/components/calendar/CalendarToolbar";
import { EntryItem } from "@/components/calendar/EntryItem";
import { dayTarget, describeTarget, targetOfTask } from "@/components/calendar/targets";
import { useCalendarDrop } from "@/components/calendar/use-calendar-drop";
import { MonthIllustration } from "@/components/empty/illustrations";
import { LoadError } from "@/components/empty/LoadError";
import { Button } from "@/components/ui/Button";
import { PlusIcon } from "@/components/ui/icons";
import { useWeekStart } from "@/lib/client/settings";
import { useTasks } from "@/lib/client/tasks";
import { type DayKey, dayKey, entriesByDay, monthWeeks, parseDayKey } from "@/lib/domain/calendar";
import { useNow } from "@/lib/hooks/use-now";
import { WEEKDAY_NAME, weekdaysFrom } from "@/lib/recurrence-label";
import { useCalendar } from "@/lib/stores/calendar";
import { useUi } from "@/lib/stores/ui";
import { useChipCapacity } from "./chip-capacity";
import { MonthDay } from "./MonthDay";

/** Arrow keys move a lifted task a day sideways, or a week up and down. */
const STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

export function MonthView() {
  const { data: tasks = [], isPending, isError, refetch } = useTasks();
  const { weekStartsOn, settled } = useWeekStart();
  const loading = isPending || !settled;
  const now = useNow();
  const router = useRouter();
  const focus = useCalendar((state) => state.focus);
  const setFocus = useCalendar((state) => state.setFocus);
  const openPalette = useUi((state) => state.openPalette);
  const onDrop = useCalendarDrop();
  /** The day whose tasks are listed under the grid on narrow screens. */
  const [picked, setPicked] = useState<DayKey | null>(null);
  const [grid, setGrid] = useState<HTMLDivElement | null>(null);

  const focusKey = focus ?? dayKey(now);
  const anchor = useMemo(() => parseDayKey(focusKey) ?? new Date(), [focusKey]);
  const weeks = useMemo(() => monthWeeks(anchor, weekStartsOn), [anchor, weekStartsOn]);
  const days = useMemo(() => weeks.flat(), [weeks]);
  const entries = useMemo(
    () => entriesByDay(tasks, days, now, weekStartsOn),
    [tasks, days, now, weekStartsOn],
  );
  const tasksById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);
  const targets = useMemo(() => days.map((day) => dayTarget(dayKey(day))), [days]);
  const maxChips = useChipCapacity(grid, weeks.length);

  if (isError) return <LoadError onRetry={() => void refetch()} />;

  const pickedDay = picked ? parseDayKey(picked) : null;
  const selected =
    pickedDay && isSameMonth(pickedDay, anchor)
      ? pickedDay
      : isSameMonth(now, anchor)
        ? now
        : startOfMonth(anchor);
  const selectedEntries = entries.get(dayKey(selected)) ?? [];
  const inMonth = days.filter((day) => isSameMonth(day, anchor));
  const count = inMonth
    .flatMap((day) => entries.get(dayKey(day)) ?? [])
    .filter((entry) => entry.kind === "task").length;
  const empty = !loading && [...entries.values()].every((list) => list.length === 0);
  const today = startOfDay(now);
  const addOn = (day: Date) => openPalette("create", { dueOn: dayKey(day) });

  return (
    <CalendarDnd
      tasks={tasksById}
      targets={targets}
      steps={STEPS}
      targetOf={targetOfTask}
      describeTarget={describeTarget}
      variant="line"
      onDrop={onDrop}
    >
      <CalendarToolbar
        label={format(anchor, "MMMM yyyy")}
        unit="month"
        onStep={(direction) => setFocus(dayKey(addMonths(startOfMonth(anchor), direction)))}
        onToday={() => {
          setFocus(null);
          setPicked(null);
        }}
        note={loading ? undefined : count === 1 ? "1 task" : `${count} tasks`}
      />

      {/* Wide screens: the grid takes the rest of the window's height, weeks sharing it equally. */}
      <div className="relative mx-5 mb-6 md:mx-8 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
        <div className="overflow-hidden rounded-2xl border-t border-l border-line bg-surface/30 shadow-card lg:flex lg:flex-1 lg:flex-col">
          <div aria-hidden className="grid grid-cols-7 border-b border-line bg-sunken/60">
            {/* Keyed by column: if the first weekday changes, the names change, nothing moves. */}
            {weekdaysFrom(weekStartsOn).map((weekday, column) => (
              <span
                key={column}
                className="border-r border-line px-2 py-1.5 text-center text-[11px] font-semibold tracking-[0.12em] text-fg-muted uppercase lg:text-left"
              >
                <span className="lg:hidden">{WEEKDAY_NAME[weekday]?.slice(0, 1)}</span>
                <span className="hidden lg:inline">{WEEKDAY_NAME[weekday]?.slice(0, 3)}</span>
              </span>
            ))}
          </div>
          <div ref={setGrid} className="grid grid-cols-7 lg:min-h-0 lg:flex-1 lg:auto-rows-fr">
            {loading
              ? // Six weeks, keyed by position: placeholders never move as the real days load.
                Array.from({ length: 42 }, (_, index) => (
                  <div
                    key={index}
                    aria-hidden
                    className="min-h-14 border-r border-b border-line p-1.5 lg:min-h-0"
                  >
                    <div className="h-4 w-1/2 skeleton rounded" />
                  </div>
                ))
              : days.map((day) => (
                  <MonthDay
                    key={day.toISOString()}
                    day={day}
                    entries={entries.get(dayKey(day)) ?? []}
                    inMonth={isSameMonth(day, anchor)}
                    today={isSameDay(day, now)}
                    past={isBefore(day, today)}
                    selected={isSameDay(day, selected)}
                    maxChips={maxChips}
                    onAdd={() => addOn(day)}
                    onSelect={() => setPicked(dayKey(day))}
                    onShowAll={() => {
                      setFocus(dayKey(day));
                      router.push("/week");
                    }}
                  />
                ))}
          </div>
        </div>
        {empty && <BlankMonth />}
      </div>

      {!loading && (
        <section
          aria-label={`${format(selected, "EEEE d MMMM")} agenda`}
          className="mx-5 mb-6 animate-fade-up md:mx-8 lg:hidden"
        >
          <header className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-2xl leading-none">{format(selected, "EEEE d MMMM")}</h2>
            {!isBefore(selected, today) && (
              <Button size="sm" onClick={() => addOn(selected)}>
                <PlusIcon className="size-4" />
                Add
              </Button>
            )}
          </header>
          {selectedEntries.length > 0 ? (
            <ul key={dayKey(selected)} data-focus-group="column" className="flex flex-col gap-1.5">
              {selectedEntries.map((entry) => (
                <EntryItem key={entry.key} entry={entry} variant="card" />
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-fg/15 px-4 py-6 text-center text-sm text-fg-muted">
              Nothing planned. A rare and beautiful thing.
            </p>
          )}
        </section>
      )}
    </CalendarDnd>
  );
}

/** Over an empty grid: a hint that lets clicks through to the days beneath. */
function BlankMonth() {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
      <div className="flex animate-fade-up flex-col items-center rounded-2xl bg-canvas/85 px-8 py-6 text-center shadow-card backdrop-blur-[2px]">
        <div className="mb-3 animate-float">
          <MonthIllustration />
        </div>
        <h2 className="text-3xl text-fg">A blank month</h2>
        <p className="mt-1 text-sm text-fg-secondary">
          Thirty-ish days of pure potential. <span className="hidden lg:inline">Click</span>
          <span className="lg:hidden">Tap</span> a day to plan something.
        </p>
      </div>
    </div>
  );
}
