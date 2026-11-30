import { DAY_MS, HOUR_MS, MINUTE_MS, WEEK_MS } from "@/lib/domain/duration";

/** Compact age for notification lists: "Just now", "5m", "3h", "2d", "4w". */
export function formatAgo(at: Date, now: Date): string {
  const elapsed = now.getTime() - at.getTime();
  if (elapsed < MINUTE_MS) return "Just now";
  if (elapsed < HOUR_MS) return `${Math.floor(elapsed / MINUTE_MS)}m`;
  if (elapsed < DAY_MS) return `${Math.floor(elapsed / HOUR_MS)}h`;
  if (elapsed < WEEK_MS) return `${Math.floor(elapsed / DAY_MS)}d`;
  return `${Math.floor(elapsed / WEEK_MS)}w`;
}
