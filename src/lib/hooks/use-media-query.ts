"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Tailwind's `md` breakpoint: the sidebar layout. */
export const DESKTOP_QUERY = "(min-width: 48rem)";

/** Whether a media query matches, kept live. False during SSR and hydration. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
