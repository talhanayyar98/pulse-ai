"use client";

import { useQuery } from "@tanstack/react-query";
import { MINUTE_MS } from "@/lib/domain/duration";
import { api } from "./api";
import { sessionKey } from "./query-keys";

export function useSession() {
  return useQuery({ queryKey: sessionKey, queryFn: api.session, staleTime: 5 * MINUTE_MS });
}

/** Whether someone is signed in; user data queries wait for it. */
export function useSignedIn(): boolean {
  return Boolean(useSession().data);
}
