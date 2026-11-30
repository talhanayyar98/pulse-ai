"use client";

import { useEffect } from "react";

interface PersistedStore {
  persist: { rehydrate: () => Promise<void> | void };
}

/**
 * Loads a persisted store's saved state after mount. Such stores use `skipHydration`: pages
 * are statically rendered with the defaults, so reading storage while rendering would mismatch.
 */
export function useRehydrate(store: PersistedStore): void {
  useEffect(() => {
    void store.persist.rehydrate();
  }, [store]);
}
