// Native Messaging link to the PasteWarden desktop app (docs/plan/phase-4.md §4.3–§4.5,
// docs/spikes/s9-native-messaging.md).
//
// The extension works fully without the desktop app. Since 2026-12-04 it looks for it on its own
// (§4.4): `nativeMessaging` is a required permission, and unless the user turned "link the
// desktop app" off, the background probes with `hello` (sendNativeMessage), and on failure stays
// quiet and retries later with backoff (EXT_PROBE_RETRY_MS → EXT_PROBE_RETRY_MAX_MS). Once
// connected it also asks `policy.get` whether the desktop confirms pastes of detected secrets.
// While connected, the desktop shows the warnings (one look, one warning): see `Guard`.
//
// Messages never carry clipboard or input text, unmasked secrets, URLs (host only) or keys: the
// only things sent besides `hello` / `policy.get` are `verdict`s (rule id, severity, host,
// action, and whether the desktop should show it).
//
// No timers: a service worker can be killed at any time, so the probe schedule lives in
// storage.local and is checked lazily (background start, before a verdict, options page).

export const NMH_NAME = 'org.pastewarden.nmh';
export const NMH_PROTOCOL_VERSION = 1;
/** First retry after a failed probe (1 min, so a desktop app started later links up soon). */
export const EXT_PROBE_RETRY_MS = 60_000;
/** Longest retry interval (10 min); also how often a working link is re-checked. */
export const EXT_PROBE_RETRY_MAX_MS = 600_000;
export const NATIVE_KEY = 'native';
/** How long "allow once" waits for the desktop to take `trust_once` before writing anyway. */
export const TRUST_ONCE_WAIT_MS = 1_500;
/** What the extension tells the host it can do. */
export const EXT_CAPS = ['verdict'] as const;

/**
 * - `off`: the user turned the link off (or the browser withheld `nativeMessaging`)
 * - `absent`: no host installed (or not allowed / crashed)
 * - `not_running`: host installed, desktop app not running
 * - `incompatible`: protocol version mismatch: the extension works alone
 * - `running`: connected
 */
export type DesktopState = 'off' | 'absent' | 'not_running' | 'incompatible' | 'running';

export interface NativeRecord {
  state: DesktopState;
  /** Consecutive failed probes. */
  failures: number;
  /** ms since epoch; 0 = probe now. */
  nextProbeAt: number;
  /** `running` only: the desktop confirms keyboard pastes of detected secrets (`policy.get`). */
  pasteGuard: boolean;
}

export const INITIAL_RECORD: NativeRecord = {
  state: 'off',
  failures: 0,
  nextProbeAt: 0,
  pasteGuard: false,
};

const STATES: readonly DesktopState[] = ['off', 'absent', 'not_running', 'incompatible', 'running'];

export function normalizeRecord(raw: unknown): NativeRecord {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  return {
    state: STATES.includes(r.state as DesktopState) ? (r.state as DesktopState) : 'off',
    failures: Math.floor(num(r.failures)),
    nextProbeAt: num(r.nextProbeAt),
    pasteGuard: r.state === 'running' && r.pasteGuard === true,
  };
}

/** Delay before the next probe after `failures` consecutive failures (≥ 1). */
export function retryDelay(failures: number): number {
  const n = Number.isFinite(failures) ? Math.max(1, Math.floor(failures)) : 1;
  // 2 ** 3 already exceeds the cap; avoid huge exponents.
  return Math.min(EXT_PROBE_RETRY_MS * 2 ** Math.min(n - 1, 8), EXT_PROBE_RETRY_MAX_MS);
}

/** The desktop state a `hello` reply means. Anything unexpected counts as `absent`. */
export function classifyHello(reply: unknown): Exclude<DesktopState, 'off'> {
  if (!reply || typeof reply !== 'object') return 'absent';
  const r = reply as Record<string, unknown>;
  if (r.ok === false && r.err === 'version') return 'incompatible';
  if (r.ok !== true || r.v !== NMH_PROTOCOL_VERSION) return 'absent';
  if (r.desktop === 'running') return 'running';
  if (r.desktop === 'not_running') return 'not_running';
  return 'absent';
}

/** Whether a `policy.get` reply says the desktop confirms pastes of detected secrets. */
export function readPasteGuard(reply: unknown): boolean {
  if (!reply || typeof reply !== 'object') return false;
  const r = reply as Record<string, unknown>;
  const p = r.policy as Record<string, unknown> | undefined;
  return r.ok === true && !!p && typeof p === 'object' && p.paste_guard_detected === true;
}

/** Record after a probe (or a failed send) that found `state`. */
export function nextRecord(
  prev: NativeRecord,
  state: DesktopState,
  now: number,
  pasteGuard = false,
): NativeRecord {
  if (state === 'off') return { ...INITIAL_RECORD };
  if (state === 'running') {
    return { state, failures: 0, nextProbeAt: now + EXT_PROBE_RETRY_MAX_MS, pasteGuard };
  }
  const failures = prev.failures + 1;
  return { state, failures, nextProbeAt: now + retryDelay(failures), pasteGuard: false };
}

export type Severity = 'low' | 'medium' | 'high';
export type VerdictAction = 'blocked' | 'warned' | 'confirm';

/** What the extension blocked or saw (no text). */
export interface VerdictInfo {
  /** Rule id: a secret's `rule_id`, a reason id, or the record kind. */
  kind: string;
  severity: Severity;
  action: VerdictAction;
}

const RULE_ID = /^[A-Za-z0-9._-]{1,96}$/;

/** `id` if it is a valid rule id, else `fallback`. */
export function ruleIdOr(id: string | undefined, fallback: string): string {
  return id !== undefined && RULE_ID.test(id) ? id : fallback;
}
const HOST = /^[a-z0-9.\-:[\]]{0,253}$/;

/** The `verdict` message, or null when a field wouldn't pass the host's validation. */
export function verdictMessage(
  v: VerdictInfo,
  host: string,
  id: number,
  notify = false,
): Record<string, unknown> | null {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (!RULE_ID.test(v.kind) || !HOST.test(h)) return null;
  if (!['low', 'medium', 'high'].includes(v.severity)) return null;
  if (!['blocked', 'warned', 'confirm'].includes(v.action)) return null;
  return {
    v: NMH_PROTOCOL_VERSION,
    id,
    op: 'verdict',
    kind: v.kind,
    severity: v.severity,
    origin_host: h,
    action: v.action,
    // Only when set: older desktop builds treat a missing field as "log only".
    ...(notify ? { notify: true } : {}),
  };
}

/**
 * The `trust_once` digest: SHA-256 (standard base64) of the text with every CRLF as LF, because
 * Chromium writes LF text to the Windows clipboard as CRLF. Must match `text_digest` in
 * `crates/platform/src/nmh/protocol.rs`.
 */
export async function textDigest(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text.replace(/\r\n/g, '\n'));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  let bin = '';
  for (const b of hash) bin += String.fromCharCode(b);
  return btoa(bin);
}

export interface NativeDeps {
  /** Whether linking is on (the user's setting, and `nativeMessaging` is granted). */
  enabled(): Promise<boolean>;
  /** `runtime.sendNativeMessage(NMH_NAME, msg)`; rejects when there is no host. */
  send(msg: Record<string, unknown>): Promise<unknown>;
  load(): Promise<unknown>;
  save(r: NativeRecord): Promise<void>;
  now(): number;
  /** Extension version for `hello`. */
  version: string;
}

export class NativeLink {
  private inflight: Promise<NativeRecord> | null = null;
  private nextId = 1;

  constructor(private readonly deps: NativeDeps) {}

  async status(): Promise<NativeRecord> {
    try {
      return normalizeRecord(await this.deps.load());
    } catch {
      return { ...INITIAL_RECORD };
    }
  }

  /** Probes if one is due (or `force`). Never throws. */
  probe(force = false): Promise<NativeRecord> {
    if (this.inflight && !force) return this.inflight;
    // Forced (the user just changed the setting or pressed "check"): the one in flight may have
    // read the setting before the change, so run again after it rather than share its answer.
    const before = this.inflight;
    const run: Promise<NativeRecord> = (before ? before.catch(() => null) : Promise.resolve(null))
      .then(() => this.doProbe(force))
      .finally(() => {
        if (this.inflight === run) this.inflight = null;
      });
    this.inflight = run;
    return run;
  }

  private async doProbe(force: boolean): Promise<NativeRecord> {
    const prev = await this.status();
    if (!(await this.permitted())) return this.store(prev, 'off');
    const now = this.deps.now();
    if (!force && prev.state !== 'off' && now < prev.nextProbeAt) return prev;
    let state: DesktopState;
    try {
      const reply = await this.deps.send({
        v: NMH_PROTOCOL_VERSION,
        id: this.id(),
        op: 'hello',
        ext: { ver: this.deps.version, caps: [...EXT_CAPS] },
      });
      state = classifyHello(reply);
    } catch {
      // No host / not allowed / host crashed: quiet downgrade (S9).
      state = 'absent';
    }
    let pasteGuard = false;
    if (state === 'running') {
      try {
        pasteGuard = readPasteGuard(
          await this.deps.send({ v: NMH_PROTOCOL_VERSION, id: this.id(), op: 'policy.get' }),
        );
      } catch {
        // Unknown policy: assume the desktop does not confirm pastes (the extension asks).
      }
    }
    // A forced probe that still fails restarts the backoff from the first step.
    return this.store(force && state !== 'running' ? INITIAL_RECORD : prev, state, pasteGuard);
  }

  /**
   * Sends a verdict when the desktop app is connected; `notify`: the desktop shows it (the page
   * did not). Never throws; false if not sent.
   */
  async sendVerdict(v: VerdictInfo, host: string, notify = false): Promise<boolean> {
    const rec = await this.probe();
    if (rec.state !== 'running') return false;
    const msg = verdictMessage(v, host, this.id(), notify);
    if (!msg) return false;
    try {
      const reply = (await this.deps.send(msg)) as Record<string, unknown> | null;
      if (reply?.ok === true) return true;
      if (reply?.desktop === 'not_running') await this.store(rec, 'not_running');
      return false;
    } catch {
      await this.store(rec, 'absent');
      return false;
    }
  }

  /**
   * "Allow once" (phase-4.md §4.4): before the extension puts `text` back on the clipboard, asks
   * the desktop to let exactly that text through once, so it does not clear it again. Sends only
   * the digest. Never throws; true only when the desktop took it (otherwise the desktop may clear
   * the text, and its tray "restore" brings it back).
   */
  async trustOnce(text: string): Promise<boolean> {
    const rec = await this.probe();
    if (rec.state !== 'running') return false;
    try {
      const sha256 = await textDigest(text);
      const reply = (await this.deps.send({
        v: NMH_PROTOCOL_VERSION,
        id: this.id(),
        op: 'trust_once',
        sha256,
      })) as Record<string, unknown> | null;
      return reply?.ok === true;
    } catch {
      return false;
    }
  }

  private async permitted(): Promise<boolean> {
    try {
      return await this.deps.enabled();
    } catch {
      return false;
    }
  }

  private async store(
    prev: NativeRecord,
    state: DesktopState,
    pasteGuard = prev.pasteGuard,
  ): Promise<NativeRecord> {
    const next = nextRecord(prev, state, this.deps.now(), pasteGuard);
    try {
      await this.deps.save(next);
    } catch {
      // Storage failures only mean we probe again sooner.
    }
    return next;
  }

  private id(): number {
    const id = this.nextId;
    this.nextId = id >= Number.MAX_SAFE_INTEGER ? 1 : id + 1;
    return id;
  }
}
