/** Allows each key at most `limit` events in any window of `windowMs`. In memory: one process. */
export class RateLimiter {
  readonly #limit: number;
  readonly #windowMs: number;
  /** Per key, when its recent events happened (ms), oldest first. */
  readonly #events = new Map<string, number[]>();
  #sweptAt = 0;

  constructor(limit: number, windowMs: number) {
    this.#limit = limit;
    this.#windowMs = windowMs;
  }

  /** Counts an event for `key` at `now` (ms); false, and not counted, when it's over the limit. */
  take(key: string, now: number): boolean {
    this.#sweep(now);
    const recent = (this.#events.get(key) ?? []).filter((at) => now - at < this.#windowMs);
    const allowed = recent.length < this.#limit;
    if (allowed) recent.push(now);
    this.#events.set(key, recent);
    return allowed;
  }

  /** Gives `key` its whole allowance back. */
  clear(key: string): void {
    this.#events.delete(key);
  }

  /** Once a window, forgets idle keys: some are whatever a stranger typed, so they'd pile up. */
  #sweep(now: number): void {
    if (now - this.#sweptAt < this.#windowMs) return;
    this.#sweptAt = now;
    for (const [key, events] of this.#events) {
      if (events.every((at) => now - at >= this.#windowMs)) this.#events.delete(key);
    }
  }
}
