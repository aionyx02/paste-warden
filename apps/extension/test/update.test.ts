import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/lib/settings';
import {
  compareSemver,
  fetchLatest,
  INITIAL_UPDATE,
  isDue,
  isNewer,
  normalizeStatus,
  normalizeUpdate,
  parseRelease,
  parseSemver,
  UPDATE_API,
  UPDATE_CHECK_INTERVAL_MS,
  UPDATE_FIRST_CHECK_DELAY_MS,
  UPDATE_MAX_BODY_BYTES,
  UpdateChecker,
  type UpdateRecord,
  updateStepsUrl,
} from '../src/lib/update';

const REPO = 'https://github.com/aionyx02/paste-warden';

function release(version = '0.2.0', over: Record<string, unknown> = {}) {
  const tag = `v${version}`;
  return {
    tag_name: tag,
    html_url: `${REPO}/releases/tag/${tag}`,
    draft: false,
    prerelease: false,
    assets: [
      {
        name: `PasteWarden_${version}_x64-setup.exe`,
        browser_download_url: `${REPO}/releases/download/${tag}/PasteWarden_${version}_x64-setup.exe`,
      },
      {
        name: `PasteWarden_${version}_chrome-edge.zip`,
        browser_download_url: `${REPO}/releases/download/${tag}/PasteWarden_${version}_chrome-edge.zip`,
      },
    ],
    ...over,
  };
}

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe('semver', () => {
  it('parses and rejects', () => {
    expect(parseSemver('1.2.3')).toEqual({ major: 1, minor: 2, patch: 3, pre: [] });
    expect(parseSemver('1.2.3-rc.1+b5')?.pre).toEqual(['rc', '1']);
    for (const bad of ['v1.2.3', '1.2', '01.2.3', '1.2.3-', '1.2.3-01', '', 'x', 3, null]) {
      expect(parseSemver(bad)).toBeNull();
    }
  });

  it('orders by precedence, prereleases below the release', () => {
    const order = [
      '0.1.3',
      '0.1.4-alpha',
      '0.1.4-alpha.1',
      '0.1.4-alpha.beta',
      '0.1.4-beta.2',
      '0.1.4-beta.11',
      '0.1.4-rc.1',
      '0.1.4',
      '0.1.10',
      '0.2.0',
      '1.0.0',
    ];
    for (let i = 0; i < order.length - 1; i++) {
      const a = parseSemver(order[i]);
      const b = parseSemver(order[i + 1]);
      if (!a || !b) throw new Error(order[i]);
      expect(compareSemver(a, b), `${order[i]} < ${order[i + 1]}`).toBeLessThan(0);
      expect(compareSemver(b, a)).toBeGreaterThan(0);
    }
    expect(isNewer('1.0.0+x', '1.0.0')).toBe(false);
  });

  it('only a newer release reminds', () => {
    expect(isNewer('0.1.4', '0.1.4-rc.1')).toBe(true);
    expect(isNewer('0.1.4', '0.1.4')).toBe(false);
    expect(isNewer('0.1.3', '0.1.4')).toBe(false);
    expect(isNewer('0.1.4', '0.1.5-rc.1')).toBe(false);
    expect(isNewer('garbage', '0.1.4')).toBe(false);
    expect(isNewer('0.2.0', 'garbage')).toBe(false);
  });
});

describe('release validation', () => {
  it('takes the chrome-edge zip of a valid release', () => {
    expect(parseRelease(release('0.2.0'))).toEqual({
      version: '0.2.0',
      download: `${REPO}/releases/download/v0.2.0/PasteWarden_0.2.0_chrome-edge.zip`,
      release: `${REPO}/releases/tag/v0.2.0`,
    });
  });

  it('rejects a bad tag', () => {
    for (const tag of ['0.2.0', 'v0.2', 'v0.2.0 ', 'latest', 'v01.2.3', 42]) {
      expect(parseRelease(release('0.2.0', { tag_name: tag })), String(tag)).toBeNull();
    }
  });

  it('rejects a foreign download URL or release page', () => {
    const r = release('0.2.0');
    const zip = r.assets[1] as { browser_download_url: string };
    zip.browser_download_url = 'https://evil.example.invalid/PasteWarden_0.2.0_chrome-edge.zip';
    expect(parseRelease(r)).toBeNull();
    const other = release('0.2.0');
    (other.assets[1] as { browser_download_url: string }).browser_download_url =
      `${REPO}/releases/download/v0.1.0/PasteWarden_0.2.0_chrome-edge.zip`;
    expect(parseRelease(other)).toBeNull();
    expect(
      parseRelease(release('0.2.0', { html_url: 'https://example.invalid/releases/tag/v0.2.0' })),
    ).toBeNull();
    expect(parseRelease(release('0.2.0', { html_url: `${REPO}/releases/tag/v0.3.0` }))).toBeNull();
  });

  it('rejects a missing asset, drafts, prereleases and junk', () => {
    const r = release('0.2.0');
    r.assets = r.assets.slice(0, 1);
    expect(parseRelease(r)).toBeNull();
    expect(parseRelease(release('0.2.0', { assets: 'x' }))).toBeNull();
    expect(parseRelease(release('0.2.0', { draft: true }))).toBeNull();
    expect(parseRelease(release('0.2.0', { prerelease: true }))).toBeNull();
    for (const junk of [null, 1, 'x', [], {}]) expect(parseRelease(junk)).toBeNull();
  });

  it('re-validates what storage holds', () => {
    const latest = parseRelease(release('0.2.0'));
    expect(normalizeUpdate({ checkedAt: 5, nextCheckAt: 6, latest }).latest).toEqual(latest);
    const tampered = { ...latest, download: 'https://example.invalid/x.zip' };
    expect(normalizeUpdate({ latest: tampered }).latest).toBeNull();
    expect(normalizeUpdate('x')).toEqual(INITIAL_UPDATE);
    expect(normalizeStatus({ update: tampered, checkedAt: 1 }).update).toBeNull();
  });
});

describe('fetchLatest', () => {
  it('asks only the fixed URL, without credentials or redirects', async () => {
    const fetchFn = vi.fn(async () => ok(release('0.2.0')));
    expect((await fetchLatest(fetchFn))?.version).toBe('0.2.0');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(UPDATE_API);
    expect(init.credentials).toBe('omit');
    expect(init.redirect).toBe('error');
    expect(init.headers).toEqual({ Accept: 'application/vnd.github+json' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('fails quietly: HTTP errors, bad JSON, thrown errors, oversized bodies', async () => {
    expect(await fetchLatest(async () => new Response('{}', { status: 403 }))).toBeNull();
    expect(await fetchLatest(async () => new Response('{', { status: 200 }))).toBeNull();
    expect(
      await fetchLatest(async () => {
        throw new TypeError('offline');
      }),
    ).toBeNull();
    const big = JSON.stringify({ ...release('0.2.0'), pad: 'x'.repeat(UPDATE_MAX_BODY_BYTES) });
    expect(await fetchLatest(async () => new Response(big, { status: 200 }))).toBeNull();
  });
});

describe('due time', () => {
  const rec = (nextCheckAt: number): UpdateRecord => ({ ...INITIAL_UPDATE, nextCheckAt });
  it('is due at the scheduled time, never when unscheduled', () => {
    expect(isDue(rec(0), 1e12)).toBe(false);
    expect(isDue(rec(1000), 999)).toBe(false);
    expect(isDue(rec(1000), 1000)).toBe(true);
    // Clock set back: a schedule more than one interval away is stale.
    expect(isDue(rec(1000 + UPDATE_CHECK_INTERVAL_MS + 1), 0)).toBe(true);
  });
});

function harness(opts: { enabled?: boolean; reply?: () => Promise<Response> } = {}) {
  let stored: unknown;
  let now = 1_000_000;
  const env = {
    enabled: opts.enabled ?? true,
  };
  const fetchFn = vi.fn(opts.reply ?? (async () => ok(release('0.2.0'))));
  const checker = new UpdateChecker({
    fetch: fetchFn,
    enabled: async () => env.enabled,
    load: async () => stored,
    save: async (r) => {
      stored = r;
    },
    now: () => now,
    version: '0.1.4',
  });
  return {
    checker,
    fetchFn,
    env,
    record: () => normalizeUpdate(stored),
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('UpdateChecker', () => {
  it('waits UPDATE_FIRST_CHECK_DELAY_MS after the first start, then every interval', async () => {
    const h = harness();
    expect(await h.checker.wake()).toBe(UPDATE_FIRST_CHECK_DELAY_MS);
    expect(h.fetchFn).not.toHaveBeenCalled();
    h.advance(UPDATE_FIRST_CHECK_DELAY_MS - 1);
    await h.checker.wake();
    expect(h.fetchFn).not.toHaveBeenCalled();
    h.advance(1);
    await h.checker.wake();
    expect(h.fetchFn).toHaveBeenCalledTimes(1);
    expect(h.record().latest?.version).toBe('0.2.0');
    h.advance(UPDATE_CHECK_INTERVAL_MS - 1);
    await h.checker.wake();
    const s = await h.checker.status();
    expect(h.fetchFn).toHaveBeenCalledTimes(1);
    expect(s.update?.version).toBe('0.2.0');
    h.advance(1);
    await h.checker.status();
    expect(h.fetchFn).toHaveBeenCalledTimes(2);
  });

  it('off: never calls fetch on its own', async () => {
    const h = harness({ enabled: false });
    for (let i = 0; i < 5; i++) {
      expect(await h.checker.wake()).toBeNull();
      const s = await h.checker.status();
      expect(s.auto).toBe(false);
      expect(s.update).toBeNull();
      h.advance(UPDATE_CHECK_INTERVAL_MS * 2);
    }
    expect(h.fetchFn).not.toHaveBeenCalled();
  });

  it('turned off after scheduling: the due check does not run', async () => {
    const h = harness();
    await h.checker.wake();
    h.env.enabled = false;
    h.advance(UPDATE_CHECK_INTERVAL_MS);
    await h.checker.wake();
    await h.checker.status();
    expect(h.fetchFn).not.toHaveBeenCalled();
  });

  it('"check now" runs even when off (user-initiated)', async () => {
    const h = harness({ enabled: false });
    const s = await h.checker.checkNow();
    expect(h.fetchFn).toHaveBeenCalledTimes(1);
    expect(s.update?.version).toBe('0.2.0');
    expect(s.checkedAt).toBeGreaterThan(0);
  });

  it('a failure keeps what was known, waits an interval, and says so only to "check now"', async () => {
    let fail = false;
    const h = harness({
      reply: async () => (fail ? new Response('', { status: 500 }) : ok(release('0.2.0'))),
    });
    await h.checker.checkNow();
    const known = h.record();
    fail = true;
    h.advance(10);
    const s = await h.checker.checkNow();
    expect(s.failed).toBe(true);
    expect(s.update?.version).toBe('0.2.0');
    expect(h.record().checkedAt).toBe(known.checkedAt);
    expect(h.record().nextCheckAt).toBe(known.checkedAt + 10 + UPDATE_CHECK_INTERVAL_MS);
  });

  it('no reminder when this version is the same or newer', async () => {
    const h = harness({ reply: async () => ok(release('0.1.4')) });
    expect((await h.checker.checkNow()).update).toBeNull();
    const h2 = harness({ reply: async () => ok(release('0.1.3')) });
    expect((await h2.checker.checkNow()).update).toBeNull();
  });

  it('concurrent wake-ups make one request', async () => {
    const h = harness();
    await Promise.all([h.checker.status(), h.checker.status(), h.checker.checkNow()]);
    expect(h.fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe('settings and links', () => {
  it('checking is on by default and can be turned off', () => {
    expect(DEFAULT_SETTINGS.updateCheck).toBe(true);
    expect(normalizeSettings({}).updateCheck).toBe(true);
    expect(normalizeSettings({ updateCheck: false }).updateCheck).toBe(false);
    expect(normalizeSettings({ updateCheck: 'no' }).updateCheck).toBe(true);
  });

  it('links the install page section about updating', () => {
    expect(updateStepsUrl('zh-TW', false)).toBe(
      'https://aionyx02.github.io/paste-warden/docs/user/install/chrome-edge/#%E6%9B%B4%E6%96%B0',
    );
    expect(updateStepsUrl('en', false)).toBe(
      'https://aionyx02.github.io/paste-warden/docs/en/user/install/chrome-edge/#updating',
    );
  });
});
