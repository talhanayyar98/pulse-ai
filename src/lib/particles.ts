/** One piece of a burst, relative to the burst's centre (CSS pixels, degrees, seconds). */
export interface Particle {
  /** Where it flies out to. */
  x: number;
  y: number;
  /** How far it then drops, for a touch of gravity. */
  fall: number;
  rotate: number;
  /** Diameter of a dot; a strip is narrower and longer. */
  size: number;
  shape: "dot" | "strip";
  delay: number;
  duration: number;
  /** Index into the burst's colours; every colour appears before any repeats. */
  colorIndex: number;
}

export interface BurstShape {
  count: number;
  /** How far particles fly, nearest and furthest. */
  distance: readonly [number, number];
  size: readonly [number, number];
  /** Drop after the flight; 0 keeps a burst flat (a ring). */
  gravity: number;
  /** Share of particles drawn as strips of confetti rather than dots. */
  strips: number;
  /** Longest extra start delay, so a big burst doesn't leave in one flat ring. */
  stagger: number;
  duration: readonly [number, number];
  colors: number;
}

/** Mulberry32: small, fast and good enough to scatter confetti. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const between = (random: () => number, [low, high]: readonly [number, number]) =>
  low + random() * (high - low);

/**
 * Lays out a burst. Particles leave at evenly spread angles (each nudged by up to half a
 * step), so the burst is full all the way round however it is seeded. The same seed always
 * gives the same burst, which keeps rendering pure.
 */
export function burstParticles(shape: BurstShape, seed: number): Particle[] {
  const random = seeded(seed);
  const step = (Math.PI * 2) / shape.count;
  const start = random() * step;
  return Array.from({ length: shape.count }, (_, index) => {
    const angle = start + index * step + (random() - 0.5) * step;
    const distance = between(random, shape.distance);
    return {
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      fall: shape.gravity * (0.6 + random() * 0.8),
      rotate: (random() < 0.5 ? -1 : 1) * between(random, [90, 420]),
      size: between(random, shape.size),
      shape: random() < shape.strips ? "strip" : "dot",
      delay: random() * shape.stagger,
      duration: between(random, shape.duration),
      colorIndex: index % shape.colors,
    };
  });
}

/** When the last particle of a burst has finished, in seconds. */
export function burstLength(particles: readonly Particle[]): number {
  return Math.max(0, ...particles.map((particle) => particle.delay + particle.duration));
}
