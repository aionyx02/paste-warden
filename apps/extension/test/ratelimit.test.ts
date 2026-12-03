import { describe, expect, it } from 'vitest';
import { MAX_RECORDS_PER_MINUTE, RateLimiter } from '../src/lib/ratelimit';

describe('RateLimiter', () => {
  it('allows up to the limit per key and window, then refuses', () => {
    const r = new RateLimiter(MAX_RECORDS_PER_MINUTE, 60_000);
    for (let i = 0; i < MAX_RECORDS_PER_MINUTE; i++) expect(r.allow(1, i)).toBe(true);
    expect(r.allow(1, 100)).toBe(false);
    // Another tab has its own budget.
    expect(r.allow(2, 100)).toBe(true);
    // The window slides.
    expect(r.allow(1, 60_000)).toBe(true);
  });

  it('a dialog limiter allows one per interval', () => {
    const r = new RateLimiter(1, 2_000);
    expect(r.allow(7, 0)).toBe(true);
    expect(r.allow(7, 1_999)).toBe(false);
    expect(r.allow(7, 2_000)).toBe(true);
  });

  it('forgets the oldest keys instead of growing without bound', () => {
    const r = new RateLimiter(1, 60_000);
    for (let k = 0; k < 1_000; k++) r.allow(k, 0);
    // Key 0 was dropped, so it is allowed again; a recent key is still limited.
    expect(r.allow(0, 1)).toBe(true);
    expect(r.allow(999, 1)).toBe(false);
  });
});
