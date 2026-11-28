import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * A key, drawn as a keycap. Inside a control, pass `hint`: the cap is then hidden from
 * assistive tech, so the control's name stays clean; give the control `aria-keyshortcuts`.
 */
export function Kbd({
  children,
  className,
  hint = false,
}: Readonly<{ children: ReactNode; className?: string; hint?: boolean }>) {
  return (
    <kbd
      aria-hidden={hint || undefined}
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-current/25 px-1 font-mono text-[11px] leading-none",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
