import { describe, expect, it } from 'vitest';
import { rulesVersion, score } from '../src/engine';
import { GOAL_PS } from './helpers';

// The arena is pinned to the v0.1.0 engine (engine/README.md; phase-6.md §6.11). Product fixes
// on `dev` must not reach it, so the version is spelled out here, not read from the workspace.
describe('pinned engine', () => {
  it('is v0.1.0', async () => {
    expect(await rulesVersion()).toBe('0.1.0');
  });

  it('still scores with the pinned build', async () => {
    const s = await score(GOAL_PS, 'no-such-token', 'en');
    expect(s.rulesVersion).toBe('0.1.0');
    expect(s.outcome).toBe('blocked');
    expect(s.reasons.length).toBeGreaterThan(0);
  });
});
