import { create } from "zustand";
import { prefersReducedMotion } from "@/lib/motion";

/** A burst of confetti at a point in the window (CSS pixels). */
export interface Burst {
  id: number;
  x: number;
  y: number;
}

interface CelebrationState {
  bursts: Burst[];
  finish: (id: number) => void;
}

/** A flurry of completions never piles up more than this many bursts. */
const MAX_BURSTS = 4;
let nextId = 1;

export const useCelebrations = create<CelebrationState>()((set) => ({
  bursts: [],
  finish: (id) => set((state) => ({ bursts: state.bursts.filter((burst) => burst.id !== id) })),
}));

/** Confetti at a point in the window. Skipped when the person prefers reduced motion. */
export function celebrateAt(x: number, y: number): void {
  if (prefersReducedMotion()) return;
  const burst = { id: nextId++, x, y };
  useCelebrations.setState((state) => ({ bursts: [...state.bursts, burst].slice(-MAX_BURSTS) }));
}

/** Confetti from the middle of an element, such as the control that just finished a task. */
export function celebrateFrom(element: Element): void {
  const rect = element.getBoundingClientRect();
  celebrateAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
}
