"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};
const onClient = () => true;
const onServer = () => false;

/** False during SSR and hydration, true afterwards. Use before creating portals into <body>. */
export function useIsClient(): boolean {
  return useSyncExternalStore(noopSubscribe, onClient, onServer);
}
