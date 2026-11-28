"use client";

import { useEffect, useState } from "react";

/** What a day shows before the grid has been measured. */
const DEFAULT_CAPACITY = 3;

/**
 * Heights in rem, from MonthDay's wide-screen classes: the cell's padding and bottom border
 * (p-1.5, border-b), the day number (size-7) and the gap above the chips (mt-1), with a little
 * to spare; one chip (text-xs line, py-0.5, border) and the gap between chips (gap-0.5).
 */
const DAY_HEAD_REM = 2.875;
const CHIP_REM = 1.375;
const CHIP_GAP_REM = 0.125;

/**
 * How many one-line chips fit in a day of the month grid (wide screens), where the weeks share
 * the window's height; "+N more" sits in the day's header. Re-measured when the grid resizes.
 */
export function useChipCapacity(grid: HTMLElement | null, weeks: number): number {
  const [capacity, setCapacity] = useState(DEFAULT_CAPACITY);

  useEffect(() => {
    if (!grid || weeks === 0) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const dayHeight = entry.contentRect.height / weeks;
      const room = dayHeight - DAY_HEAD_REM * rem + CHIP_GAP_REM * rem;
      setCapacity(Math.max(1, Math.floor(room / ((CHIP_REM + CHIP_GAP_REM) * rem))));
    });
    observer.observe(grid);
    return () => observer.disconnect();
  }, [grid, weeks]);

  return capacity;
}
