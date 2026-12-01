import type { IncomingHttpHeaders } from "node:http";
import { getToken } from "next-auth/jwt";

/** Auth.js names its session cookie like this on https sites, and without the prefix on http. */
const SECURE_SESSION_COOKIE = "__Secure-authjs.session-token";

export interface SocketUser {
  id: string;
  /** When the session ends (ms since the epoch), if it says. */
  expiresAt: number | null;
}

function firstValue(header: string | string[] | undefined): string | undefined {
  const value = Array.isArray(header) ? header[0] : header;
  return value?.split(",")[0]?.trim() || undefined;
}

/**
 * Whether the page opening the socket is on this site. Browsers send the cookie with a socket
 * opened from any site, so without this check another site could read the person's chat.
 * Behind a proxy the host the browser asked for arrives as X-Forwarded-Host, which a page's
 * script can't set.
 */
export function isSameSite(headers: IncomingHttpHeaders): boolean {
  const host = firstValue(headers["x-forwarded-host"]) ?? headers.host;
  if (!headers.origin || !host) return false;
  try {
    return new URL(headers.origin).host === host;
  } catch {
    return false;
  }
}

/** The signed-in person, from the session cookie the socket request carries; null if none. */
export async function sessionUser(
  headers: IncomingHttpHeaders,
  secret: string,
): Promise<SocketUser | null> {
  const { cookie } = headers;
  if (!cookie) return null;
  const token = await getToken({
    req: { headers: { cookie } },
    secret,
    secureCookie: cookie.includes(SECURE_SESSION_COOKIE),
  });
  if (!token?.uid) return null;
  return { id: token.uid, expiresAt: typeof token.exp === "number" ? token.exp * 1000 : null };
}
