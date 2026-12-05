// Diagnostics export (docs/spec/diagnostics.md): recent events as codes only, kept in
// `storage.session` by the background (cleared when the browser closes), exported as plain text
// from the options page when the user asks. Never clipboard text, masked values, full URLs or
// registered secrets: event and field names are fixed here, and every value goes through
// `sanitize`.

/** Most events kept; older ones are dropped and counted. */
export const DIAG_MAX_EVENTS = 200;
/** Events a single tab may record per minute (a page looping writes must not flood the log). */
export const DIAG_MAX_PER_MINUTE = 30;
/** Longest field value after sanitizing. */
export const DIAG_VALUE_MAX = 80;
/** Most fields per event. */
const DIAG_MAX_FIELDS = 12;
export const DIAG_KEY = 'diag';
export const DIAG_FORMAT = 1;

/** The only event names accepted (docs/spec/diagnostics.md, extension table). */
export const DIAG_EVENTS = [
  'ext.start',
  'engine.ready',
  'engine.error',
  'verdict',
  'dialog',
  'native',
  'clipboard.write',
  'ratelimit',
  'error',
] as const;
export type DiagEventName = (typeof DIAG_EVENTS)[number];

export type DiagValue = string | number | boolean | readonly string[] | null | undefined;
export type DiagFields = Record<string, DiagValue>;

/** One stored event: time (ms since epoch), name, sanitized `[key, value]` pairs. */
export interface DiagEvent {
  t: number;
  e: DiagEventName;
  f: [string, string][];
}

export interface DiagLog {
  events: DiagEvent[];
  /** Events pushed out by DIAG_MAX_EVENTS. */
  dropped: number;
}

export const EMPTY_LOG: DiagLog = { events: [], dropped: 0 };

const KEY_RE = /^[a-z][a-z0-9_]{0,23}$/;

/**
 * A field value as it may appear in the export: only `A–Z a–z 0–9 . _ : / @ + - ,`, anything
 * else becomes `_`, at most DIAG_VALUE_MAX characters; empty (or missing) is `-`. Arrays are
 * joined with `,` after each item is cleaned.
 */
export function sanitize(v: DiagValue): string {
  if (v === null || v === undefined) return '-';
  if (Array.isArray(v)) {
    const items = (v as readonly unknown[])
      .map((x) => sanitize(String(x)))
      .filter((x) => x !== '-');
    return items.length === 0 ? '-' : sanitize(items.join(','));
  }
  const s = String(v)
    .replace(/[^A-Za-z0-9._:/@+\-,]/g, '_')
    .slice(0, DIAG_VALUE_MAX);
  return s === '' ? '-' : s;
}

export function isDiagEventName(v: unknown): v is DiagEventName {
  return typeof v === 'string' && (DIAG_EVENTS as readonly string[]).includes(v);
}

/** A stored event from untrusted input (a content-script message), or null. */
export function makeEvent(name: unknown, fields: unknown, t: number): DiagEvent | null {
  if (!isDiagEventName(name)) return null;
  const f: [string, string][] = [];
  if (fields && typeof fields === 'object' && !Array.isArray(fields)) {
    for (const [k, v] of Object.entries(fields as Record<string, unknown>)) {
      if (f.length >= DIAG_MAX_FIELDS) break;
      if (!KEY_RE.test(k)) continue;
      const ok =
        v === null ||
        v === undefined ||
        ['string', 'number', 'boolean'].includes(typeof v) ||
        (Array.isArray(v) && v.every((x) => typeof x === 'string'));
      if (!ok) continue;
      f.push([k, sanitize(v as DiagValue)]);
    }
  }
  return { t: Number.isFinite(t) ? t : 0, e: name, f };
}

/** Appends `ev`, dropping (and counting) the oldest beyond `max`. Pure. */
export function appendEvent(log: DiagLog, ev: DiagEvent, max = DIAG_MAX_EVENTS): DiagLog {
  const events = [...log.events, ev];
  const over = Math.max(0, events.length - max);
  return { events: events.slice(over), dropped: log.dropped + over };
}

/** A stored log from `storage.session`, validated (anything odd is dropped). */
export function normalizeLog(raw: unknown): DiagLog {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const events: DiagEvent[] = [];
  if (Array.isArray(r.events)) {
    for (const x of r.events.slice(-DIAG_MAX_EVENTS)) {
      const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
      const fields = Array.isArray(o.f)
        ? Object.fromEntries(
            (o.f as unknown[]).filter(
              (p): p is [string, string] =>
                Array.isArray(p) && typeof p[0] === 'string' && typeof p[1] === 'string',
            ),
          )
        : {};
      const ev = makeEvent(o.e, fields, typeof o.t === 'number' ? o.t : 0);
      if (ev) events.push(ev);
    }
  }
  const dropped =
    typeof r.dropped === 'number' && Number.isFinite(r.dropped) && r.dropped >= 0
      ? Math.floor(r.dropped)
      : 0;
  return { events, dropped };
}

interface SessionArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}

/** The background's writer: serialized read-modify-write of the ring in `storage.session`. */
export function diagStore(area: SessionArea, now: () => number = () => Date.now()) {
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = queue.then(fn, fn);
    queue = next.catch(() => {});
    return next;
  };
  return {
    record(name: unknown, fields: unknown): Promise<boolean> {
      const ev = makeEvent(name, fields, now());
      if (!ev) return Promise.resolve(false);
      return serial(async () => {
        const log = normalizeLog((await area.get(DIAG_KEY))[DIAG_KEY]);
        await area.set({ [DIAG_KEY]: appendEvent(log, ev) });
        return true;
      }).catch(() => false);
    },
    read: (): Promise<DiagLog> =>
      serial(async () => normalizeLog((await area.get(DIAG_KEY))[DIAG_KEY])).catch(() => EMPTY_LOG),
    clear: (): Promise<void> => serial(() => area.remove(DIAG_KEY)).catch(() => {}),
  };
}

const iso = (t: number) => {
  try {
    return new Date(t).toISOString();
  } catch {
    return '-';
  }
};

/** Header values may have words: clean each word. */
const words = (v: string) =>
  v
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => sanitize(w))
    .join(' ') || '-';

export interface ReportInput {
  version: string;
  platform: string;
  generated: number;
  status: DiagFields;
  settings: DiagFields;
  log: DiagLog;
}

/** The export text (format 1, docs/spec/diagnostics.md). */
export function buildReport(input: ReportInput): string {
  const kv = (fields: DiagFields) => {
    const lines = Object.entries(fields)
      .filter(([k]) => KEY_RE.test(k))
      .map(([k, v]) => `${k}=${sanitize(v)}`);
    return lines.length === 0 ? ['none'] : lines;
  };
  const events: string[] = [];
  if (input.log.dropped > 0) events.push(`dropped=${input.log.dropped}`);
  for (const ev of input.log.events) {
    const f = ev.f.map(([k, v]) => ` ${k}=${v}`).join('');
    events.push(`${iso(ev.t)} ${ev.e}${f}`);
  }
  if (input.log.events.length === 0) events.push('none');
  return [
    `PasteWarden diagnostics (format ${DIAG_FORMAT})`,
    'product: extension',
    `version: ${words(input.version)}`,
    `platform: ${words(input.platform)}`,
    `generated: ${iso(input.generated)}`,
    '',
    '[status]',
    ...kv(input.status),
    '',
    '[settings]',
    ...kv(input.settings),
    '',
    '[events]',
    ...events,
    '',
    '[crash]',
    'none',
    '',
  ].join('\n');
}

interface NavigatorLike {
  userAgent?: string;
  userAgentData?: { brands?: { brand: string; version: string }[]; platform?: string };
}

/** Browser name + major version and OS, e.g. `Chrome 160 Windows`. */
export function platformOf(nav: NavigatorLike): string {
  const ua = nav.userAgent ?? '';
  let browserName = '';
  const brands = nav.userAgentData?.brands ?? [];
  const pick =
    brands.find((b) => /edge/i.test(b.brand)) ??
    brands.find((b) => /chrome/i.test(b.brand) && !/chromium/i.test(b.brand)) ??
    brands.find((b) => !/not.?a.?brand/i.test(b.brand));
  if (pick) browserName = `${pick.brand} ${pick.version}`;
  if (!browserName) {
    const m =
      /Firefox\/(\d+)/.exec(ua) ?? /Edg\/(\d+)/.exec(ua) ?? /Chrome\/(\d+)/.exec(ua) ?? null;
    if (m) {
      const name = m[0].startsWith('Firefox')
        ? 'Firefox'
        : m[0].startsWith('Edg')
          ? 'Edge'
          : 'Chrome';
      browserName = `${name} ${m[1]}`;
    }
  }
  let os = nav.userAgentData?.platform ?? '';
  if (!os) {
    if (/Windows/.test(ua)) os = 'Windows';
    else if (/Android/.test(ua)) os = 'Android';
    else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS';
    else if (/Linux/.test(ua)) os = 'Linux';
  }
  return `${browserName || 'unknown'} ${os || 'unknown'}`;
}

/** Download name: `paste-warden-diagnostics-20261206T083000Z.txt`. */
export function diagFileName(t: number): string {
  return `paste-warden-diagnostics-${iso(t)
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z')}.txt`;
}

export const ISSUE_URL =
  'https://github.com/aionyx02/paste-warden/issues/new?template=bug_report.yml';
