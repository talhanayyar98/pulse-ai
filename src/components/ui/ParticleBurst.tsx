"use client";

import { motion } from "motion/react";
import { useMemo } from "react";
import { cn } from "@/lib/cn";
import { type BurstShape, burstLength, burstParticles, type Particle } from "@/lib/particles";

/** The palette's hues, with brass (the nav accent) for a little shine. */
const COLORS = [
  "bg-success",
  "bg-brand",
  "bg-nav-accent",
  "bg-info",
  "bg-progress",
  "bg-teal",
  "bg-plum",
] as const;

export const BURSTS = {
  /** Ticking a subtask: a tight ring of sparks around the box. */
  spark: {
    count: 8,
    distance: [14, 18],
    size: [3, 4],
    gravity: 0,
    strips: 0,
    stagger: 0,
    duration: [0.5, 0.6],
    colors: COLORS.length,
  },
  /** Finishing a task: confetti that flies out, then settles a little. */
  celebration: {
    count: 20,
    distance: [38, 80],
    size: [5, 8],
    gravity: 22,
    strips: 0.45,
    stagger: 0.06,
    duration: [0.7, 0.95],
    colors: COLORS.length,
  },
} as const satisfies Record<string, BurstShape>;

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

/**
 * Particles flying out from the middle of the nearest positioned ancestor. Decorative only.
 * Callers skip it under reduced motion: without its movement it would just flash.
 */
export function ParticleBurst({
  shape,
  seed,
  onComplete,
}: Readonly<{ shape: BurstShape; seed: number; onComplete?: () => void }>) {
  const particles = useMemo(() => burstParticles(shape, seed), [shape, seed]);
  const length = burstLength(particles);
  const last = particles.findIndex((particle) => particle.delay + particle.duration === length);

  return (
    <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2">
      {particles.map((particle, index) => (
        <Piece
          key={index}
          particle={particle}
          onComplete={index === last ? onComplete : undefined}
        />
      ))}
    </span>
  );
}

function Piece({
  particle,
  onComplete,
}: Readonly<{ particle: Particle; onComplete?: () => void }>) {
  const strip = particle.shape === "strip";
  const width = strip ? particle.size * 0.45 : particle.size;
  const height = strip ? particle.size * 1.5 : particle.size;
  const timing = { duration: particle.duration, delay: particle.delay };

  return (
    <motion.span
      className={cn(
        "absolute",
        strip ? "rounded-[1px]" : "rounded-full",
        COLORS[particle.colorIndex],
      )}
      style={{ width, height, left: -width / 2, top: -height / 2 }}
      initial={{ x: 0, y: 0, opacity: 1, scale: 0.3, rotate: 0 }}
      animate={{
        x: particle.x,
        // Out along the arc, then a short drop.
        y: [0, particle.y, particle.y + particle.fall],
        opacity: [1, 1, 0],
        scale: [0.3, 1, 0.6],
        rotate: particle.rotate,
      }}
      transition={{
        default: { ...timing, ease: EASE_OUT_EXPO },
        y: { ...timing, times: [0, 0.55, 1], ease: ["easeOut", "easeIn"] },
        opacity: { ...timing, times: [0, 0.65, 1] },
        scale: { ...timing, times: [0, 0.3, 1] },
      }}
      onAnimationComplete={onComplete}
    />
  );
}
