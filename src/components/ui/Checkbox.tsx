"use client";

import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { springs } from "@/lib/motion";
import { BURSTS, ParticleBurst } from "./ParticleBurst";

/** A tick that draws itself in when checked and fades out when cleared. */
export function CheckMark({
  checked,
  className,
}: Readonly<{ checked: boolean; className?: string }>) {
  return (
    <svg viewBox="0 0 16 16" className={cn("text-on-brand", className)} aria-hidden>
      <motion.path
        d="M3.5 8.5l3 3 6-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
      />
    </svg>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
}: Readonly<{ checked: boolean; onChange: (checked: boolean) => void; label: string }>) {
  // Increments on each tick so the burst replays; 0 means "never ticked here".
  const [burst, setBurst] = useState(0);
  const reduceMotion = useReducedMotion();

  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={() => {
        if (!checked) setBurst((count) => count + 1);
        onChange(!checked);
      }}
      whileTap={{ scale: 0.8 }}
      transition={springs.press}
      className={cn(
        "relative grid size-5 shrink-0 place-items-center rounded-md border transition-[background-color,border-color,box-shadow] duration-200",
        checked
          ? "border-success bg-success"
          : "border-line-strong bg-surface hover:border-success",
      )}
    >
      <CheckMark checked={checked} className="size-3.5" />
      {burst > 0 && !reduceMotion && (
        <ParticleBurst key={burst} shape={BURSTS.spark} seed={burst} />
      )}
    </motion.button>
  );
}
