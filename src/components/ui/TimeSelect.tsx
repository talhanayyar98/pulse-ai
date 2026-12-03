"use client";

import type { Ref } from "react";
import { ClockIcon, PlusIcon, XIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import {
  type ClockParts,
  fromClockParts,
  type Meridiem,
  toClockParts,
  twoDigits,
} from "@/lib/clock";

const HOURS = Array.from({ length: 12 }, (_, index) => index + 1);
const MINUTE_STEP = 5;
const MINUTES = Array.from({ length: 60 / MINUTE_STEP }, (_, index) => index * MINUTE_STEP);
const MERIDIEMS: readonly Meridiem[] = ["AM", "PM"];
const NOON_FALLBACK: ClockParts = { hour: 12, minute: 0, meridiem: "PM" };

/** One picker within a group of them, and the box around the group. */
export const PICKER =
  "appearance-none rounded-md bg-transparent px-1 py-0.5 text-center tabular-nums -outline-offset-1 enabled:cursor-pointer enabled:hover:bg-fg/6";
export const PICKER_GROUP =
  "inline-flex items-center rounded-[0.625rem] border border-line-strong bg-surface px-1 py-1 text-sm text-fg transition-colors duration-150 focus-within:border-focus hover:border-fg/30";

/**
 * A time of day as hour, minute and AM/PM. Native time inputs follow the device's 12- or
 * 24-hour setting; this always reads "2:30 PM". `value` and `onChange` speak "HH:mm".
 */
export function TimeSelect({
  label,
  value,
  onChange,
  disabled = false,
  hourRef,
}: Readonly<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** The hour picker, for focusing the control when it appears. */
  hourRef?: Ref<HTMLSelectElement>;
}>) {
  const parts = toClockParts(value) ?? NOON_FALLBACK;
  const set = (patch: Partial<ClockParts>) => onChange(fromClockParts({ ...parts, ...patch }));
  // A minute off the five-minute grid (set on another device, say) stays selectable.
  const minutes = MINUTES.includes(parts.minute)
    ? MINUTES
    : [...MINUTES, parts.minute].sort((a, b) => a - b);

  return (
    <div
      role="group"
      aria-label={label}
      className={cn(PICKER_GROUP, disabled && "pointer-events-none opacity-50")}
    >
      <select
        ref={hourRef}
        aria-label="Hour"
        value={parts.hour}
        disabled={disabled}
        onChange={(event) => set({ hour: Number(event.target.value) })}
        className={PICKER}
      >
        {HOURS.map((hour) => (
          <option key={hour} value={hour}>
            {hour}
          </option>
        ))}
      </select>
      <span aria-hidden className="text-fg-muted">
        :
      </span>
      <select
        aria-label="Minute"
        value={parts.minute}
        disabled={disabled}
        onChange={(event) => set({ minute: Number(event.target.value) })}
        className={PICKER}
      >
        {minutes.map((minute) => (
          <option key={minute} value={minute}>
            {twoDigits(minute)}
          </option>
        ))}
      </select>
      <select
        aria-label="AM or PM"
        value={parts.meridiem}
        disabled={disabled}
        onChange={(event) => {
          const meridiem = MERIDIEMS.find((candidate) => candidate === event.target.value);
          if (meridiem) set({ meridiem });
        }}
        className={cn(PICKER, "ml-0.5 font-medium")}
      >
        {MERIDIEMS.map((meridiem) => (
          <option key={meridiem} value={meridiem}>
            {meridiem}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * An optional time of day: "Add time" until there is one, then the picker and a way to
 * drop it again. `value` is "HH:mm", or "" for none.
 */
export function OptionalTime({
  label,
  value,
  onAdd,
  onChange,
  onRemove,
  hourRef,
}: Readonly<{
  label: string;
  value: string;
  /** Asked to add a time: the caller picks a sensible one. */
  onAdd: () => void;
  onChange: (value: string) => void;
  onRemove: () => void;
  hourRef?: Ref<HTMLSelectElement>;
}>) {
  if (!value) {
    return (
      <button
        type="button"
        onClick={onAdd}
        className="flex h-8.5 items-center gap-1.5 rounded-[0.625rem] border border-dashed border-line-strong px-2.5 text-sm text-fg-secondary transition-colors hover:border-fg/30 hover:bg-surface hover:text-fg"
      >
        <PlusIcon className="size-3.5" />
        Add time
      </button>
    );
  }
  return (
    <span className="flex items-center gap-0.5">
      <ClockIcon aria-hidden className="mr-1 size-4 text-fg-muted" />
      <TimeSelect label={label} value={value} onChange={onChange} hourRef={hourRef} />
      <button
        type="button"
        aria-label="Remove the time"
        title="Remove the time"
        onClick={onRemove}
        className="grid size-7 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-fg/6 hover:text-fg"
      >
        <XIcon className="size-3.5" />
      </button>
    </span>
  );
}
