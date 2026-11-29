"use client";

import { motion } from "motion/react";
import { type KeyboardEvent, type ReactNode, useId } from "react";
import { cn } from "@/lib/cn";
import { springs } from "@/lib/motion";

/** An option's own colours: its text while unselected, and the thumb and text once selected. */
export interface SegmentTone {
  idle: string;
  thumb: string;
  active: string;
}

const SIZES = {
  sm: { group: "rounded-xl p-0.5", option: "px-2.5 py-1 text-xs", gap: "gap-1.5" },
  md: { group: "rounded-[14px] p-1", option: "px-3.5 py-1.5 text-sm", gap: "gap-2" },
} as const;

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; icon?: ReactNode; tone?: SegmentTone }>;
  onChange: (value: T) => void;
  disabled?: boolean;
  size?: keyof typeof SIZES;
}

/** A radio group drawn as a segmented control. Arrow keys move the selection. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  size = "sm",
}: SegmentedProps<T>) {
  const thumbId = useId();
  const sizing = SIZES[size];

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (step === undefined || disabled) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.value === value);
    const nextIndex = (index + step + options.length) % options.length;
    const next = options[nextIndex];
    if (!next) return;
    onChange(next.value);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[nextIndex]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onKeyDown={onKeyDown}
      className={cn(
        "inline-flex flex-wrap border border-line bg-sunken",
        sizing.group,
        disabled && "opacity-60",
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        const { tone } = option;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative rounded-[10px] font-medium transition-colors duration-200 enabled:active:scale-95",
              sizing.option,
              active
                ? (tone?.active ?? "text-fg")
                : cn(
                    tone?.idle ?? "text-fg-secondary enabled:hover:text-fg",
                    "enabled:hover:bg-fg/4",
                  ),
            )}
          >
            {active && (
              <motion.span
                layoutId={thumbId}
                transition={springs.snappy}
                className={cn(
                  "absolute inset-0 rounded-[10px]",
                  tone?.thumb ?? "bg-surface shadow-card ring-1 ring-fg/5",
                )}
              />
            )}
            <span className={cn("relative flex items-center", sizing.gap)}>
              {option.icon}
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
