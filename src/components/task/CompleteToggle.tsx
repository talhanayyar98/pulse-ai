"use client";

import { motion } from "motion/react";
import { useRef } from "react";
import { CheckMark } from "@/components/ui/Checkbox";
import { cn } from "@/lib/cn";
import { springs } from "@/lib/motion";
import { celebrateFrom } from "@/lib/stores/celebrations";

/** Ticks a task off (with confetti from the tick), or opens it again. */
export function CompleteToggle({
  done,
  onChange,
}: Readonly<{ done: boolean; onChange: (done: boolean) => void }>) {
  const tick = useRef<HTMLSpanElement>(null);

  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={done}
      onClick={() => {
        if (!done && tick.current) celebrateFrom(tick.current);
        onChange(!done);
      }}
      whileTap={{ scale: 0.94 }}
      transition={springs.press}
      className={cn(
        "group inline-flex h-8 shrink-0 items-center gap-2 rounded-full border pr-3 pl-1.5 text-sm font-medium transition-[background-color,border-color,color] duration-200",
        done
          ? "border-success/40 bg-success/10 text-success"
          : "border-line-strong bg-surface text-fg-secondary hover:border-success/60 hover:text-fg",
      )}
    >
      <span
        ref={tick}
        className={cn(
          "grid size-5 place-items-center rounded-full border transition-[background-color,border-color] duration-200",
          done ? "border-success bg-success" : "border-line-strong group-hover:border-success",
        )}
      >
        <CheckMark checked={done} className="size-3.5" />
      </span>
      Complete
    </motion.button>
  );
}
