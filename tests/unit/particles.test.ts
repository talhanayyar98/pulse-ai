import { describe, expect, it } from "vitest";
import { type BurstShape, burstLength, burstParticles } from "@/lib/particles";

const SHAPE: BurstShape = {
  count: 20,
  distance: [38, 80],
  size: [5, 8],
  gravity: 22,
  strips: 0.45,
  stagger: 0.06,
  duration: [0.7, 0.95],
  colors: 7,
};

describe("burstParticles", () => {
  it("lays out the same burst for the same seed, and another for another seed", () => {
    expect(burstParticles(SHAPE, 7)).toEqual(burstParticles(SHAPE, 7));
    expect(burstParticles(SHAPE, 8)).not.toEqual(burstParticles(SHAPE, 7));
  });

  it("keeps every particle within the shape's ranges", () => {
    for (const seed of [1, 2, 3, 99, 2 ** 31]) {
      const particles = burstParticles(SHAPE, seed);
      expect(particles).toHaveLength(SHAPE.count);
      for (const particle of particles) {
        const distance = Math.hypot(particle.x, particle.y);
        expect(distance).toBeGreaterThanOrEqual(SHAPE.distance[0] - 1e-9);
        expect(distance).toBeLessThanOrEqual(SHAPE.distance[1] + 1e-9);
        expect(particle.size).toBeGreaterThanOrEqual(SHAPE.size[0]);
        expect(particle.size).toBeLessThanOrEqual(SHAPE.size[1]);
        expect(particle.delay).toBeGreaterThanOrEqual(0);
        expect(particle.delay).toBeLessThanOrEqual(SHAPE.stagger);
        expect(particle.duration).toBeGreaterThanOrEqual(SHAPE.duration[0]);
        expect(particle.duration).toBeLessThanOrEqual(SHAPE.duration[1]);
        expect(particle.fall).toBeGreaterThanOrEqual(0);
        expect(Math.abs(particle.rotate)).toBeGreaterThanOrEqual(90);
      }
    }
  });

  it("fills the whole circle: no gap wider than two steps", () => {
    for (const seed of [1, 42, 1234]) {
      const angles = burstParticles(SHAPE, seed)
        .map((particle) => (Math.atan2(particle.y, particle.x) + Math.PI * 2) % (Math.PI * 2))
        .sort((a, b) => a - b);
      const gaps = angles.map((angle, index) =>
        index === 0 ? angle + Math.PI * 2 - (angles.at(-1) ?? 0) : angle - (angles[index - 1] ?? 0),
      );
      expect(Math.max(...gaps)).toBeLessThanOrEqual(((Math.PI * 2) / SHAPE.count) * 2 + 1e-9);
    }
  });

  it("uses every colour before repeating one", () => {
    const colors = burstParticles(SHAPE, 5).map((particle) => particle.colorIndex);
    expect(new Set(colors.slice(0, SHAPE.colors)).size).toBe(SHAPE.colors);
  });

  it("keeps a burst without gravity or strips flat and round", () => {
    const ring = burstParticles({ ...SHAPE, gravity: 0, strips: 0 }, 3);
    expect(ring.every((particle) => particle.fall === 0 && particle.shape === "dot")).toBe(true);
  });
});

describe("burstLength", () => {
  it("is when the slowest particle finishes", () => {
    const particles = burstParticles(SHAPE, 11);
    const length = burstLength(particles);
    expect(particles.some((particle) => particle.delay + particle.duration === length)).toBe(true);
    expect(particles.every((particle) => particle.delay + particle.duration <= length)).toBe(true);
    expect(burstLength([])).toBe(0);
  });
});
