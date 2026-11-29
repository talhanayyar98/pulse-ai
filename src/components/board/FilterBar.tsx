"use client";

import type { ReactNode } from "react";
import { PriorityIcon } from "@/components/task/PriorityIcon";
import { Button } from "@/components/ui/Button";
import { LayersIcon, MonthIcon, WeekIcon, XIcon } from "@/components/ui/icons";
import { Segmented, type SegmentTone } from "@/components/ui/Segmented";
import { cn } from "@/lib/cn";
import { hasActiveFilters, HORIZON_FILTERS, type HorizonFilter } from "@/lib/domain/filters";
import { PRIORITIES, PRIORITY_LABEL, type Priority } from "@/lib/domain/task";
import { labelTone } from "@/lib/label-tone";
import { useBoardFilters } from "@/lib/stores/board-filters";

/** Each horizon in its own colour: navy for everything, blue for the week, plum for the month. */
const HORIZON: Record<HorizonFilter, { label: string; icon: ReactNode; tone: SegmentTone }> = {
  all: {
    label: "All",
    icon: <LayersIcon className="size-4" />,
    tone: { idle: "text-nav", thumb: "bg-nav shadow-card", active: "text-nav-fg" },
  },
  week: {
    label: "This week",
    icon: <WeekIcon className="size-4" />,
    tone: { idle: "text-info", thumb: "bg-info shadow-card", active: "text-on-brand" },
  },
  month: {
    label: "This month",
    icon: <MonthIcon className="size-4" />,
    tone: { idle: "text-plum", thumb: "bg-plum shadow-card", active: "text-on-brand" },
  },
};
const HORIZON_OPTIONS = HORIZON_FILTERS.map((value) => ({ value, ...HORIZON[value] }));

/** A pressed priority chip takes its icon's hue. */
const PRIORITY_PRESSED: Record<Priority, string> = {
  low: "border-slate/45 bg-slate/10 text-slate",
  medium: "border-info/45 bg-info/10 text-info",
  high: "border-warning/45 bg-warning/10 text-warning",
  urgent: "border-danger/45 bg-danger/10 text-danger",
};

export function FilterBar({
  labels,
  visibleCount,
  totalCount,
}: Readonly<{ labels: string[]; visibleCount: number; totalCount: number }>) {
  const filters = useBoardFilters((state) => state.filters);
  const { setHorizon, togglePriority, toggleLabel, clear } = useBoardFilters.getState();
  const active = hasActiveFilters(filters);
  const selectedLabel = (label: string) =>
    filters.labels.some((selected) => selected.toLowerCase() === label.toLowerCase());
  // Keep selected labels visible even if no task uses them any more, so they can be cleared.
  const labelChips = [
    ...labels,
    ...filters.labels.filter(
      (label) => !labels.some((l) => l.toLowerCase() === label.toLowerCase()),
    ),
  ];

  return (
    <div
      role="group"
      aria-label="Filter tasks"
      // One sideways-scrolling row on phones so the board stays in view; wraps on wider screens.
      className="flex [scrollbar-width:none] items-center gap-x-4 gap-y-2 overflow-x-auto px-5 pb-5 md:flex-wrap md:overflow-visible md:px-8 [&>*]:shrink-0"
    >
      <Segmented
        label="Planning horizon"
        size="md"
        value={filters.horizon}
        options={HORIZON_OPTIONS}
        onChange={setHorizon}
      />

      {labelChips.length > 0 && (
        <ChipGroup label="Labels">
          {labelChips.map((label) => (
            <Chip key={label} pressed={selectedLabel(label)} onClick={() => toggleLabel(label)}>
              <span className={labelTone(label).text}>#</span>
              {label}
            </Chip>
          ))}
        </ChipGroup>
      )}

      {active && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-fg-secondary tabular-nums">
            {visibleCount} of {totalCount}
          </span>
          <Button variant="ghost" size="sm" className="group" onClick={clear}>
            <XIcon className="size-3.5 transition-transform duration-300 ease-spring group-hover:rotate-90" />
            Clear
          </Button>
        </div>
      )}

      {/* Pushed to the far right of the row. */}
      <ChipGroup label="Priority" className="md:ml-auto">
        {PRIORITIES.map((priority) => (
          <Chip
            key={priority}
            pressed={filters.priorities.includes(priority)}
            pressedClassName={PRIORITY_PRESSED[priority]}
            onClick={() => togglePriority(priority)}
          >
            <PriorityIcon
              priority={priority}
              className="transition-transform duration-300 ease-spring group-hover:scale-115 group-hover:-rotate-8"
            />
            {PRIORITY_LABEL[priority]}
          </Chip>
        ))}
      </ChipGroup>
    </div>
  );
}

function ChipGroup({
  label,
  className,
  children,
}: Readonly<{ label: string; className?: string; children: ReactNode }>) {
  return (
    <div role="group" aria-label={label} className={cn("flex items-center gap-1.5", className)}>
      {children}
    </div>
  );
}

function Chip({
  pressed,
  pressedClassName = "border-brand/45 bg-brand/10 text-brand-text",
  onClick,
  children,
}: Readonly<{
  pressed: boolean;
  /** Border, fill and text while pressed. */
  pressedClassName?: string;
  onClick: () => void;
  children: ReactNode;
}>) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "group inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-medium transition-[color,background-color,border-color,box-shadow,translate,scale] duration-200 hover:-translate-y-px active:scale-95",
        pressed
          ? cn(pressedClassName, "shadow-card")
          : "border-line bg-surface text-fg-secondary hover:border-line-strong hover:text-fg hover:shadow-card",
      )}
    >
      {children}
    </button>
  );
}
