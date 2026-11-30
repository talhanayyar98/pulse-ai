"use client";

import { useMemo, useState } from "react";
import { LoadError } from "@/components/empty/LoadError";
import { useWeekStartsOn } from "@/lib/client/settings";
import { useTaskActions, useTasks } from "@/lib/client/tasks";
import { hasActiveFilters, matchesFilters, splitDoneTasks } from "@/lib/domain/filters";
import { normalizeLabels, type Task, tasksInColumn } from "@/lib/domain/task";
import { TASK_STATUSES, type TaskStatus } from "@/lib/domain/task-status";
import { useNow } from "@/lib/hooks/use-now";
import { useRehydrate } from "@/lib/hooks/use-rehydrate";
import { useBoardFilters } from "@/lib/stores/board-filters";
import { BoardDnd } from "./BoardDnd";
import { DoneOlderToggle } from "./DoneOlderToggle";
import { FilterBar } from "./FilterBar";

const EMPTY_COLUMN_COPY: Record<TaskStatus, string> = {
  backlog: "Ideas wait here. No pressure.",
  todo: "Nothing queued. Suspiciously calm.",
  in_progress: "Idle hands. Pick something up.",
  done: "Victories land here.",
};

export function BoardView() {
  const { data: tasks = [], isPending, isError, refetch } = useTasks();
  const actions = useTaskActions();
  const filters = useBoardFilters((state) => state.filters);
  const now = useNow();
  const weekStartsOn = useWeekStartsOn();

  // Saved filters are applied after hydration (the page itself is static).
  useRehydrate(useBoardFilters);

  const visible = useMemo(
    () => tasks.filter((task) => matchesFilters(task, filters, now, weekStartsOn)),
    [tasks, filters, now, weekStartsOn],
  );
  const [showOlderDone, setShowOlderDone] = useState(false);
  // Backlog starts folded into a rail each visit; a click slides it open.
  const [backlogOpen, setBacklogOpen] = useState(false);
  const olderDone = useMemo(
    () => splitDoneTasks(tasksInColumn(visible, "done"), now).older,
    [visible, now],
  );
  const columns = useMemo(() => {
    const hidden = new Set(showOlderDone ? [] : olderDone.map((task) => task.id));
    return Object.fromEntries(
      TASK_STATUSES.map((status) => [
        status,
        tasksInColumn(visible, status).filter((task) => !hidden.has(task.id)),
      ]),
    ) as Record<TaskStatus, Task[]>;
  }, [visible, olderDone, showOlderDone]);
  const labels = useMemo(
    () =>
      normalizeLabels(tasks.flatMap((task) => task.labels)).sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: "base" }),
      ),
    [tasks],
  );
  const filtering = hasActiveFilters(filters);

  if (isError) return <LoadError onRetry={() => void refetch()} />;

  return (
    <>
      <FilterBar labels={labels} visibleCount={visible.length} totalCount={tasks.length} />
      <BoardDnd
        columns={columns}
        loading={isPending}
        folds={{ backlog: { open: backlogOpen, onToggle: () => setBacklogOpen((open) => !open) } }}
        onMove={(taskId, status, order) => actions.update(taskId, { status, order })}
        renderEmpty={(status) => (
          <p className="grid h-36 animate-fade-up place-items-center rounded-xl border border-dashed border-fg/15 bg-surface/50 px-4 text-center text-sm text-fg-muted transition-colors duration-300 hover:border-fg/25 hover:text-fg-secondary">
            {filtering && tasks.some((task) => task.status === status)
              ? "Nothing here matches your filters."
              : EMPTY_COLUMN_COPY[status]}
          </p>
        )}
        renderFooter={(status) =>
          status === "done" && olderDone.length > 0 ? (
            <DoneOlderToggle
              count={olderDone.length}
              expanded={showOlderDone}
              onToggle={() => setShowOlderDone((shown) => !shown)}
            />
          ) : null
        }
      />
    </>
  );
}
