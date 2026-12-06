// Checking GitHub for a newer release (docs/spec/update-check.md).
//
// The background asks `GET /repos/aionyx02/paste-warden/releases/latest` with no credentials,
// no cookies and no identifiers, at most once per `UPDATE_CHECK_INTERVAL_MS`. The answer is
// validated against fixed URL prefixes; anything unexpected counts as "no update". Nothing is
// downloaded or opened automatically, and the extension never pops anything up: the popup and
// the options page show a small banner when they are opened.
//
// No timers to rely on: the service worker can be killed at any time, so the schedule lives in
// storage.local (`nextCheckAt`) and is checked lazily (worker start, popup / options opened).
// With "check for updates" off, `fetch` is never called except by the user's "check now".

export const UPDATE_KEY = 'update';
export const UPDATE_API = 'https://api.github.com/repos/aionyx02/paste-warden/releases/latest';
export const REPO_URL = 'https://github.com/aionyx02/paste-warden';
export const SITE_URL = 'https://aionyx02.github.io/paste-warden/';
const DOWNLOAD_PREFIX = `${REPO_URL}/releases/download/`;
const RELEASE_PREFIX = `${REPO_URL}/releases/tag/`;

/** Delay of the first check after install or the first worker start. */
export const UPDATE_FIRST_CHECK_DELAY_MS = 60_000;
/** Time between checks (also after a failed one: GitHub allows 60 unauthenticated calls/h). */
export const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const UPDATE_TIMEOUT_MS = 10_000;
export const UPDATE_MAX_BODY_BYTES = 256 * 1024;
/** Longest tag / asset name we look at. */
const MAX_NAME_LEN = 128;

export interface Semver {
  major: number;
  minor: number;
  patch: number;
  /** Prerelease identifiers; empty for a release. */
  pre: string[];
}

const SEMVER =
  /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

/** Parses `1.2.3`, `1.2.3-rc.1`, `1.2.3+build` (build metadata ignored). Null if invalid. */
export function parseSemver(s: unknown): Semver | null {
  if (typeof s !== 'string' || s.length > MAX_NAME_LEN) return null;
  const m = SEMVER.exec(s);
  if (!m) return null;
  const pre = m[4] ? m[4].split('.') : [];
  // Numeric prerelease identifiers must not have leading zeros (semver §9).
  if (pre.some((p) => /^\d+$/.test(p) && p.length > 1 && p.startsWith('0'))) return null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre };
}

/** Semver precedence: negative if a < b, 0 if equal, positive if a > b. */
export function compareSemver(a: Semver, b: Semver): number {
  for (const k of ['major', 'minor', 'patch'] as const) {
    if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  }
  // A release ranks above any of its prereleases.
  if (a.pre.length === 0 || b.pre.length === 0) {
    return a.pre.length === b.pre.length ? 0 : a.pre.length === 0 ? 1 : -1;
  }
  const n = Math.min(a.pre.length, b.pre.length);
  for (let i = 0; i < n; i++) {
    const x = a.pre[i] as string;
    const y = b.pre[i] as string;
    if (x === y) continue;
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn) return Number(x) < Number(y) ? -1 : 1;
    if (xn !== yn) return xn ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return a.pre.length === b.pre.length ? 0 : a.pre.length < b.pre.length ? -1 : 1;
}

/** Whether `latest` is newer than `current`. Invalid versions never are. */
export function isNewer(latest: string, current: string): boolean {
  const a = parseSemver(latest);
  const b = parseSemver(current);
  return !!a && !!b && compareSemver(a, b) > 0;
}

/** A validated release: only these three strings are ever kept. */
export interface UpdateInfo {
  /** Without the `v`. */
  version: string;
  /** `PasteWarden_<version>_chrome-edge.zip` under the release's download prefix. */
  download: string;
  /** The release page. */
  release: string;
}

export const assetName = (version: string) => `PasteWarden_${version}_chrome-edge.zip`;

/** Whether `info` points where a release of `version` must point. */
export function isValidInfo(info: unknown): info is UpdateInfo {
  const i = info as UpdateInfo;
  if (!i || typeof i !== 'object' || !parseSemver(i.version)) return false;
  const tag = `v${i.version}`;
  return (
    i.download === `${DOWNLOAD_PREFIX}${tag}/${assetName(i.version)}` &&
    i.release === `${RELEASE_PREFIX}${tag}`
  );
}

/** The release in a `/releases/latest` reply, or null when anything is off. */
export function parseRelease(json: unknown): UpdateInfo | null {
  if (!json || typeof json !== 'object') return null;
  const r = json as Record<string, unknown>;
  const tag = r.tag_name;
  if (typeof tag !== 'string' || !tag.startsWith('v')) return null;
  const version = tag.slice(1);
  if (!parseSemver(version)) return null;
  if (r.draft === true || r.prerelease === true) return null;
  if (r.html_url !== `${RELEASE_PREFIX}${tag}`) return null;
  if (!Array.isArray(r.assets)) return null;
  const want = assetName(version);
  const prefix = `${DOWNLOAD_PREFIX}${tag}/`;
  for (const a of r.assets.slice(0, 200)) {
    if (!a || typeof a !== 'object') continue;
    const { name, browser_download_url: url } = a as Record<string, unknown>;
    if (name !== want || typeof url !== 'string') continue;
    if (!url.startsWith(prefix)) return null;
    const info = { version, download: url, release: r.html_url };
    return isValidInfo(info) ? info : null;
  }
  return null;
}

/** What storage.local keeps (spec: version, URLs, check time; plus the schedule). */
export interface UpdateRecord {
  /** Last successful check, ms since epoch; 0 = never. */
  checkedAt: number;
  /** When the next automatic check is due; 0 = not scheduled yet. */
  nextCheckAt: number;
  latest: UpdateInfo | null;
}

export const INITIAL_UPDATE: UpdateRecord = { checkedAt: 0, nextCheckAt: 0, latest: null };

export function normalizeUpdate(raw: unknown): UpdateRecord {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  const latest = isValidInfo(r.latest)
    ? { version: r.latest.version, download: r.latest.download, release: r.latest.release }
    : null;
  return { checkedAt: num(r.checkedAt), nextCheckAt: num(r.nextCheckAt), latest };
}

/** Whether an automatic check is due. A clock set back by more than a day also counts. */
export function isDue(r: UpdateRecord, now: number): boolean {
  if (r.nextCheckAt === 0) return false;
  return now >= r.nextCheckAt || r.nextCheckAt - now > UPDATE_CHECK_INTERVAL_MS;
}

/** Reply to `update-status` / `update-check`. */
export interface UpdateStatus {
  /** "Check for updates automatically". */
  auto: boolean;
  checkedAt: number;
  /** Set only when newer than this extension. */
  update: UpdateInfo | null;
  /** `update-check` only: the check failed. */
  failed?: boolean;
}

export function normalizeStatus(raw: unknown): UpdateStatus {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    auto: r.auto !== false,
    checkedAt: typeof r.checkedAt === 'number' && r.checkedAt > 0 ? r.checkedAt : 0,
    update: isValidInfo(r.update) ? r.update : null,
    failed: r.failed === true,
  };
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Reads at most `max` bytes of the body; null if it is longer. */
async function readCapped(res: Response, max: number): Promise<string | null> {
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > max) return null;
  if (!res.body) {
    const text = await res.text();
    return new TextEncoder().encode(text).length > max ? null : text;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      void reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) {
    all.set(c, off);
    off += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

/** One request to the GitHub API. Null on any failure (never throws). */
export async function fetchLatest(fetchFn: Fetch): Promise<UpdateInfo | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), UPDATE_TIMEOUT_MS);
  try {
    const res = await fetchFn(UPDATE_API, {
      method: 'GET',
      headers: { Accept: 'application/vnd.github+json' },
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: ctl.signal,
    });
    if (!res.ok) return null;
    const text = await readCapped(res, UPDATE_MAX_BODY_BYTES);
    if (text === null) return null;
    return parseRelease(JSON.parse(text));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface UpdateEnv {
  fetch: Fetch;
  /** The "check for updates" setting. */
  enabled(): Promise<boolean>;
  load(): Promise<unknown>;
  save(r: UpdateRecord): Promise<void>;
  now(): number;
  /** This extension's version (manifest). */
  version: string;
}

export class UpdateChecker {
  private inflight: Promise<UpdateStatus> | null = null;

  constructor(private readonly env: UpdateEnv) {}

  private async record(): Promise<UpdateRecord> {
    return normalizeUpdate(await this.env.load());
  }

  private statusOf(r: UpdateRecord, auto: boolean, failed = false): UpdateStatus {
    const update = r.latest && isNewer(r.latest.version, this.env.version) ? r.latest : null;
    return { auto, checkedAt: r.checkedAt, update, ...(failed ? { failed } : {}) };
  }

  /**
   * Worker start: schedules the first check `UPDATE_FIRST_CHECK_DELAY_MS` from now when there
   * is none yet, and runs one when it is due. Returns ms until the next check (for a best-effort
   * timer), or null when checking is off.
   */
  async wake(): Promise<number | null> {
    try {
      if (!(await this.env.enabled())) return null;
      const r = await this.record();
      const now = this.env.now();
      if (r.nextCheckAt === 0) {
        await this.env.save({ ...r, nextCheckAt: now + UPDATE_FIRST_CHECK_DELAY_MS });
        return UPDATE_FIRST_CHECK_DELAY_MS;
      }
      if (isDue(r, now)) {
        await this.run(true);
        return UPDATE_CHECK_INTERVAL_MS;
      }
      return Math.max(0, r.nextCheckAt - now);
    } catch {
      return null;
    }
  }

  /** For the popup / options page: the stored result, after a check if one is due. */
  async status(): Promise<UpdateStatus> {
    try {
      const auto = await this.env.enabled();
      const r = await this.record();
      // Opening the popup / options page counts as a wake-up; a never-scheduled check runs now.
      if (auto && (r.nextCheckAt === 0 || isDue(r, this.env.now()))) return this.run(true);
      return this.statusOf(r, auto);
    } catch {
      return { auto: true, checkedAt: 0, update: null };
    }
  }

  /** "Check now" (user-initiated): runs even with automatic checks off. */
  checkNow(): Promise<UpdateStatus> {
    return this.run(false);
  }

  private run(automatic: boolean): Promise<UpdateStatus> {
    if (!this.inflight) {
      this.inflight = this.check(automatic).finally(() => {
        this.inflight = null;
      });
    }
    return this.inflight;
  }

  private async check(automatic: boolean): Promise<UpdateStatus> {
    const auto = await this.env.enabled();
    // Re-read: another wake-up may have changed it, or the user turned checking off meanwhile.
    if (automatic && !auto) return this.statusOf(await this.record(), auto);
    const before = await this.record();
    const latest = await fetchLatest(this.env.fetch);
    const now = this.env.now();
    const next = now + UPDATE_CHECK_INTERVAL_MS;
    const r: UpdateRecord = latest
      ? { checkedAt: now, nextCheckAt: next, latest }
      : // Failed: keep what we knew, try again at the next interval.
        { ...before, nextCheckAt: next };
    await this.env.save(r);
    return this.statusOf(r, auto, latest === null);
  }
}

/** Where the update steps are: the install page's "Updating" section, in the UI language. */
export function updateStepsUrl(locale: string, firefox: boolean): string {
  const base = 'https://aionyx02.github.io/paste-warden/docs/';
  const en = locale !== 'zh-TW';
  if (firefox) return `${base}${en ? 'en/' : ''}user/install/firefox/`;
  return en
    ? `${base}en/user/install/chrome-edge/#updating`
    : `${base}user/install/chrome-edge/#%E6%9B%B4%E6%96%B0`;
}
