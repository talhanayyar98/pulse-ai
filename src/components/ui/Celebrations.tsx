"use client";

import { useCelebrations } from "@/lib/stores/celebrations";
import { BURSTS, ParticleBurst } from "./ParticleBurst";

/** Draws the confetti for finished tasks above everything, drawer included. */
export function Celebrations() {
  const bursts = useCelebrations((state) => state.bursts);
  const finish = useCelebrations((state) => state.finish);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-60 overflow-hidden">
      {bursts.map((burst) => (
        <span key={burst.id} className="absolute" style={{ left: burst.x, top: burst.y }}>
          <ParticleBurst
            shape={BURSTS.celebration}
            seed={burst.id}
            onComplete={() => finish(burst.id)}
          />
        </span>
      ))}
    </div>
  );
}
