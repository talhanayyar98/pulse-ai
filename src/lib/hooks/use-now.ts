"use client";

import { useSyncExternalStore } from "react";
import { MINUTE_MS } from "@/lib/domain/duration";

function subscribe(onChange: () => void): () => void {
  const timer = setInterval(onChange, MINUTE_MS / 4);
  return () => clearInterval(timer);
}

/** Current time rounded to the minute; re-renders when the minute changes. */
function minuteNow(): number {
  return Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
}

export function useNow(): Date {
  return new Date(useSyncExternalStore(subscribe, minuteNow, minuteNow));
}
