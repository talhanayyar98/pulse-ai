"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { STATUS_TONE } from "@/components/task/status-tone";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { TASK_STATUS_LABEL, type TaskStatus } from "@/lib/domain/task-status";
import { springs } from "@/lib/motion";

export const COLUMN_DROP_PREFIX = "column:";

/** A column that folds into a narrow rail, and opens again on a click. */
export interface ColumnFold {
  open: boolean;
  onToggle: () => void;
}

/**
 * A board column: a drop target for its whole height, and a sortable list of cards.
 * With `fold`, it can be folded into a rail that still takes dropped cards.
 */
export function BoardColumn({
  status,
  count,
  taskIds,
  highlighted,
  fold,
  children,
}: Readonly<{
  status: TaskStatus;
  count: number;
  taskIds: string[];
  /** The column a dragged card is currently over: it gets a ring in its own hue. */
  highlighted: boolean;
  fold?: ColumnFold;
  children: ReactNode;
}>) {
  const label = TASK_STATUS_LABEL[status];
  const tone = STATUS_TONE[status];
  const folded = fold !== undefined && !fold.open;
  const { setNodeRef } = useDroppable({ id: `${COLUMN_DROP_PREFIX}${status}` });

  return (
    <section
      aria-label={label}
      className={cn(
        // Width (and, from xl, flex-grow) animate, so a folding column slides like a drawer.
        "relative flex shrink-0 snap-start flex-col rounded-2xl border border-t-[3px] transition-[width,flex-grow,box-shadow] duration-500 ease-out-expo xl:min-w-0",
        folded ? "w-14 xl:grow-0" : "w-[min(20rem,82vw)] xl:w-0 xl:grow",
        // Clips the column's content while it slides open or shut.
        fold && "overflow-hidden",
        tone.soft,
        tone.border,
        highlighted && cn("ring-2", tone.ring),
      )}
    >
      {folded ? (
        <button
          ref={setNodeRef}
          type="button"
          aria-expanded={false}
          aria-label={`Open ${label}, ${count === 1 ? "1 task" : `${count} tasks`}`}
          title={`Open ${label}`}
          onClick={fold.onToggle}
          className="group/rail flex flex-1 animate-view-in flex-col items-center gap-3 px-2 pt-3.5 pb-4 text-fg -outline-offset-4 transition-colors duration-200 hover:bg-fg/4"
        >
          <ChevronRightIcon className="size-4 text-fg-muted transition-transform duration-300 ease-spring group-hover/rail:translate-x-0.5 group-hover/rail:text-fg" />
          {/* The name comes first in the DOM (with a space before the count), so the button's
              text reads "Backlog 3", as its label does; `order` still shows the count on top. */}
          <span className="order-last font-display text-lg leading-none whitespace-nowrap [writing-mode:vertical-rl]">
            {label}
          </span>{" "}
          <CountBadge count={count} className={tone.count} />
        </button>
      ) : (
        // Fixed minimum width: while the column slides open, cards are revealed, not squeezed.
        <div className={cn("flex flex-1 flex-col", fold && "min-w-56 animate-view-in")}>
          <header className="flex items-center gap-2.5 px-4 pt-3.5 pb-3">
            <span className="relative flex size-2" aria-hidden>
              {status === "in_progress" && (
                <span className={cn("absolute inset-0 animate-ping-soft rounded-full", tone.dot)} />
              )}
              <span className={cn("relative size-2 rounded-full", tone.dot)} />
            </span>
            <h2 className="text-xl leading-none text-fg">{label}</h2>
            <CountBadge count={count} className={cn("ml-auto", tone.count)} />
            {fold && (
              <button
                type="button"
                aria-expanded
                aria-label={`Fold ${label} away`}
                title={`Fold ${label} away`}
                onClick={fold.onToggle}
                // Negative margins: the button mustn't make this header taller than its neighbours'.
                className="group/fold -my-1 -mr-1.5 grid size-7 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-fg/6 hover:text-fg"
              >
                <ChevronLeftIcon className="size-4 transition-transform duration-300 ease-spring group-hover/fold:-translate-x-0.5" />
              </button>
            )}
          </header>
          <div ref={setNodeRef} className="flex min-h-48 flex-1 flex-col gap-2 px-3 pb-3">
            <SortableContext id={status} items={taskIds} strategy={verticalListSortingStrategy}>
              {children}
            </SortableContext>
          </div>
        </div>
      )}
    </section>
  );
}

/** Re-keyed so the count pops whenever it changes. */
function CountBadge({ count, className }: Readonly<{ count: number; className: string }>) {
  return (
    <motion.span
      key={count}
      initial={{ scale: 1.35, opacity: 0.5 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={springs.pop}
      className={cn(
        "min-w-6 rounded-full px-2 py-0.5 text-center text-xs font-semibold tabular-nums",
        className,
      )}
    >
      {count}
    </motion.span>
  );
}
