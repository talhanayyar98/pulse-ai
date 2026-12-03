"use client";

import { type CSSProperties, useState } from "react";

/** Which way `position` last moved: 1 forward, -1 back, 0 while it hasn't. */
export function useDirection(position: number): -1 | 0 | 1 {
  const [last, setLast] = useState<{ position: number; direction: -1 | 0 | 1 }>({
    position,
    direction: 0,
  });
  if (last.position === position) return last.direction;
  const direction = position > last.position ? 1 : -1;
  setLast({ position, direction });
  return direction;
}

/** Slides an element in from the side being headed to, each time it appears; nothing for 0. */
export function slideFrom(direction: -1 | 0 | 1): { className?: string; style?: CSSProperties } {
  if (direction === 0) return {};
  return {
    className: "animate-slide-in",
    style: { "--slide-from": `${direction * 2}rem` } as CSSProperties,
  };
}
