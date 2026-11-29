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
        folded ? "w-16 xl:grow-0" : "w-[min(20rem,82vw)] xl:w-0 xl:grow",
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
          className="group/rail relative isolate flex flex-1 animate-view-in flex-col items-center gap-3 px-1.5 pt-3.5 pb-4 -outline-offset-4 transition-colors duration-300 hover:bg-fg/4"
        >
          {/* A band of light runs down the rail on hover. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 -translate-y-full bg-linear-to-b from-transparent via-white/70 to-transparent group-hover/rail:animate-rail-sheen"
          />
          <ChevronRightIcon className="size-4 shrink-0 text-fg-muted transition-transform duration-300 ease-spring group-hover/rail:translate-x-0.5 group-hover/rail:text-fg" />
          {/* The name comes first in the DOM (with a space before the count), so the button's
              text reads "Backlog 3", as its label does; `order` still shows the count on top. */}
          <RailName label={label} className={tone.text} />{" "}
          <CountBadge count={count} className={cn("shrink-0", tone.count)} />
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

/**
 * A folded column's name, one upright capital per line, stacked tightly under the count.
 * The letters are sized from the rail's height (container query units), so they're big on a
 * tall rail and still fit a short one. A slow wave lifts them one after another, like a pulse.
 */
function RailName({ label, className }: Readonly<{ label: string; className: string }>) {
  return (
    <span
      className={cn(
        "[container-type:size] order-last flex min-h-0 w-full flex-1 flex-col items-center font-display leading-[0.9] uppercase",
        className,
      )}
    >
      {[...label].map((letter, index) => (
        <span
          // Letters repeat, so the position is their identity.
          key={index}
          className="block text-[clamp(1.125rem,min(10.5cqh,75cqw),2.5rem)] transition-[translate,color] duration-500 ease-spring group-hover/rail:translate-x-0.5 group-hover/rail:text-fg"
          style={{ transitionDelay: `${index * 35}ms` }}
        >
          <span
            className="block animate-letter-wave"
            // The first wave waits for the rail's entrance to finish.
            style={{ animationDelay: `${1200 + index * 120}ms` }}
          >
            {letter}
          </span>
        </span>
      ))}
    </span>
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
