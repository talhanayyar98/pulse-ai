import { HOUR_MS, MINUTE_MS } from "@/lib/domain/duration";
import { RateLimiter } from "../rate-limit";

const createLimits = () => ({
  /** Sign-in tries with one email. */
  signIn: new RateLimiter(5, 15 * MINUTE_MS),
  /** Reset links asked for with one email. */
  resetLink: new RateLimiter(3, HOUR_MS),
});

const shared = globalThis as typeof globalThis & {
  __pulseAuthLimits?: ReturnType<typeof createLimits>;
};

/** One set per process: pages and API routes may each load their own copy of this module. */
export const authLimits = (shared.__pulseAuthLimits ??= createLimits());
