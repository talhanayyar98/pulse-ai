import type { Transition } from "motion/react";

/**
 * Shared spring presets so every micro-interaction feels like the same app. Under the system's
 * reduced-motion setting, MotionConfig (AppProviders) skips their transform animations.
 */
export const springs = {
  /** Indicators and small UI that should snap into place. */
  snappy: { type: "spring", stiffness: 520, damping: 38, mass: 0.7 },
  /** Press feedback on buttons and links. */
  press: { type: "spring", stiffness: 700, damping: 30 },
  /** Counts and badges that pop when they change: a little overshoot. */
  pop: { type: "spring", stiffness: 600, damping: 22 },
  /** Dialogs and popovers settling into place. */
  dialog: { type: "spring", stiffness: 460, damping: 34 },
  /** The side drawer: heavier, so it glides in rather than snaps. */
  drawer: { type: "spring", stiffness: 340, damping: 36 },
} as const satisfies Record<string, Transition>;

/** Whether the person asked their system for less motion (false outside the browser). */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
