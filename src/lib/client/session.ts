"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { sessionKey } from "./query-keys";

export function useSession() {
  return useQuery({ queryKey: sessionKey, queryFn: api.session, staleTime: 5 * 60_000 });
}

/** Whether someone is signed in; user data queries wait for it. */
export function useSignedIn(): boolean {
  return Boolean(useSession().data);
}
