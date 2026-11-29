import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Line doodles on a 24-unit grid: the things a planner's desk is full of. */
const DOODLE = {
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12.5 2.75 2.75L16 9.5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  star: (
    <path d="m12 3.5 2.6 5.3 5.9.9-4.25 4.1 1 5.85L12 16.9l-5.25 2.75 1-5.85L3.5 9.7l5.9-.9z" />
  ),
  bell: <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />,
  pulse: <path d="M2.5 12h4.5l2-5 4 10 2-5h6.5" />,
  bulb: (
    <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.45 1 1.15 1 1.9V16h5v-.2c0-.75.4-1.45 1-1.9A6 6 0 0 0 12 3z" />
  ),
  flag: <path d="M5 21V4h11l-2 4 2 4H5" />,
  sparkle: (
    <path d="M12 3c.5 4.5 2.5 6.5 7 7-4.5.5-6.5 2.5-7 7-.5-4.5-2.5-6.5-7-7 4.5-.5 6.5-2.5 7-7z" />
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  coffee: (
    <path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M9 3.5c-.7.9-.7 1.6 0 2.5M12.5 3.5c-.7.9-.7 1.6 0 2.5" />
  ),
  checklist: <path d="M9.5 6H20M9.5 12H20M9.5 18H20M3.5 6l1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2" />,
} satisfies Record<string, ReactNode>;

interface Placement {
  doodle: keyof typeof DOODLE;
  /** Position in the viewport, in percent. */
  x: number;
  y: number;
  /** Size in px. */
  size: number;
  tone: string;
  /** Seconds per loop, and how far into its loop the doodle starts (so they never move in step). */
  seconds: number;
  offset: number;
}

const PLACEMENTS: readonly Placement[] = [
  { doodle: "calendar", x: 30, y: 5, size: 40, tone: "text-brand", seconds: 26, offset: 3 },
  { doodle: "check", x: 54, y: 14, size: 34, tone: "text-success", seconds: 31, offset: 11 },
  { doodle: "clock", x: 80, y: 7, size: 38, tone: "text-info", seconds: 28, offset: 19 },
  { doodle: "star", x: 93, y: 30, size: 30, tone: "text-warning", seconds: 23, offset: 7 },
  { doodle: "coffee", x: 8, y: 26, size: 34, tone: "text-progress", seconds: 34, offset: 14 },
  { doodle: "checklist", x: 36, y: 32, size: 34, tone: "text-slate", seconds: 29, offset: 22 },
  { doodle: "bell", x: 22, y: 52, size: 34, tone: "text-plum", seconds: 25, offset: 5 },
  { doodle: "pulse", x: 64, y: 48, size: 46, tone: "text-brand", seconds: 33, offset: 17 },
  { doodle: "bulb", x: 88, y: 68, size: 38, tone: "text-progress", seconds: 27, offset: 9 },
  { doodle: "flag", x: 42, y: 76, size: 32, tone: "text-info", seconds: 30, offset: 25 },
  { doodle: "target", x: 14, y: 84, size: 36, tone: "text-slate", seconds: 24, offset: 13 },
  { doodle: "sparkle", x: 70, y: 88, size: 30, tone: "text-brand", seconds: 21, offset: 4 },
];

/**
 * Fixed, decorative paper behind every screen: two faint washes of terracotta and blue drifting
 * very slowly, faint planner doodles floating about, and ink grain for texture. Pure CSS: no JS,
 * no layout cost. Reduced motion keeps everything still.
 */
export function AmbientBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute -top-[35vmax] -right-[25vmax] size-[75vmax] animate-drift rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-brand)_8%,transparent),transparent_62%)]" />
      <div className="absolute -bottom-[40vmax] -left-[30vmax] size-[80vmax] animate-drift-slow rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-info)_7%,transparent),transparent_60%)]" />
      {PLACEMENTS.map(({ doodle, x, y, size, tone, seconds, offset }) => (
        <svg
          key={doodle}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cn("absolute animate-float-icon opacity-[0.13]", tone)}
          style={
            {
              left: `${x}%`,
              top: `${y}%`,
              width: size,
              height: size,
              animationDuration: `${seconds}s`,
              animationDelay: `-${offset}s`,
            } satisfies CSSProperties
          }
        >
          {DOODLE[doodle]}
        </svg>
      ))}
      <div className="absolute inset-0 bg-grain opacity-[0.05]" />
    </div>
  );
}
