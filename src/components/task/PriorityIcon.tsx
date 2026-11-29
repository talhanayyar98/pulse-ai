import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { PRIORITY_LABEL, type Priority } from "@/lib/domain/task";

const TONE: Record<Priority, string> = {
  low: "text-slate",
  medium: "text-info",
  high: "text-warning",
  urgent: "text-danger",
};

/** Drawn on a 16-unit grid, over the tile. */
const GLYPH: Record<Priority, ReactNode> = {
  low: <path d="M5 6.75 8 9.75l3-3" />,
  medium: <path d="M5 6.5h6M5 9.5h6" />,
  high: <path d="M5 8.25 8 5.25l3 3M5 11.25l3-3 3 3" />,
  urgent: (
    <path
      d="M8 3.6c.4 1.75 2.75 2.85 2.75 5.85a2.75 2.75 0 0 1-5.5 0c0-1.4.65-2.25 1.35-2.8.05.95.45 1.55 1 1.75-.25-1.65-.15-3.45.4-4.8Z"
      className="fill-white stroke-none"
    />
  ),
};

/**
 * A rounded tile per priority, warming from slate (low) through blue and amber to rose:
 * a chevron down, an even bar, a double chevron up, and for urgent a flame on a solid tile.
 */
export function PriorityIcon({
  priority,
  className,
}: Readonly<{ priority: Priority; className?: string }>) {
  return (
    <svg
      viewBox="0 0 16 16"
      role="img"
      aria-label={`${PRIORITY_LABEL[priority]} priority`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-4 shrink-0", TONE[priority], className)}
    >
      <rect
        x="0.75"
        y="0.75"
        width="14.5"
        height="14.5"
        rx="4.25"
        className={cn("stroke-none", priority === "urgent" ? "fill-current" : "fill-current/14")}
      />
      {GLYPH[priority]}
    </svg>
  );
}
