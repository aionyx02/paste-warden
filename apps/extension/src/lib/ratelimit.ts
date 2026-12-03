// Per-key sliding-window limits for work a page can trigger without a user gesture
// (security audit 2026-12-03): a page calling writeText with a new command in a loop
// could otherwise flood the recent-blocks list, spawn one native host per call and keep
// a dialog open at will (the setup a clickjacking attempt needs). The block itself is
// never limited: the clipboard is still neutralized; only the bookkeeping is skipped.

/** Block records and verdicts forwarded to the desktop app, per tab per minute. */
export const MAX_RECORDS_PER_MINUTE = 10;
/**
 * Blocked dialogs shown per tab within DIALOG_WINDOW_MS. A short burst is normal (a user
 * copying twice, a page and its iframe); a page looping writeText is not.
 */
export const MAX_DIALOGS_PER_WINDOW = 3;
export const DIALOG_WINDOW_MS = 10_000;
/** Keys remembered before the oldest are dropped (closed tabs). */
const MAX_KEYS = 256;

export class RateLimiter {
  private readonly hits = new Map<string | number, number[]>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  /** Counts a hit for `key` at `now`; false when the key is over its limit. */
  allow(key: string | number, now: number): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.delete(key);
    this.hits.set(key, recent);
    if (this.hits.size > MAX_KEYS) {
      const oldest = this.hits.keys().next().value;
      if (oldest !== undefined) this.hits.delete(oldest);
    }
    return true;
  }
}
