import { LocaleSwitcher, ShieldMark, ThemeSwitcher, useLocale } from '@paste-warden/ui';
import { type FormEvent, type ReactNode, useEffect, useId, useState } from 'react';
import { browser } from 'wxt/browser';
import {
  buildReport,
  type DiagLog,
  diagFileName,
  diagStore,
  ISSUE_URL,
  platformOf,
} from '../../lib/diagnostics';
import type { ToBackground } from '../../lib/messages';
import { type DesktopState, INITIAL_RECORD, NATIVE_KEY, normalizeRecord } from '../../lib/native';
import {
  type ExtSettings,
  effectivePacks,
  normalizeHost,
  PACKS,
  type Pack,
} from '../../lib/settings';
import { REPO_URL, SITE_URL } from '../../lib/update';
import { Switch } from '../../ui/Switch';
import { useSettings } from '../../ui/settings-store';
import { UpdateBanner, type UpdateState, useUpdateStatus } from '../../ui/update';

function Section({
  title,
  description,
  children,
  anchor,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  /** Element id, for in-page links. */
  anchor?: string;
}) {
  const id = useId();
  return (
    <section
      id={anchor}
      aria-labelledby={id}
      className="rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)]"
    >
      <h2 id={id} className="text-base font-semibold">
        {title}
      </h2>
      {description ? <p className="mt-1 text-sm text-fg-muted">{description}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

type BoolKey = {
  [K in keyof ExtSettings]: ExtSettings[K] extends boolean ? K : never;
}[keyof ExtSettings];

function Toggle({ k, id, disabled }: { k: BoolKey; id: string; disabled?: boolean }) {
  const { t } = useLocale();
  const { settings, update } = useSettings();
  return (
    <Switch
      label={t(`ui-ext-opt-${id}`)}
      description={t(`ui-ext-opt-${id}-desc`)}
      checked={settings[k]}
      disabled={disabled}
      onChange={(v) => update({ [k]: v } as Partial<ExtSettings>)}
    />
  );
}

function Packs() {
  const { t } = useLocale();
  const { settings, update } = useSettings();
  const auto = settings.packs === null;
  const active = effectivePacks(settings, navigator.languages);
  const toggle = (pack: Pack, on: boolean) => {
    const set = new Set(active);
    if (on) set.add(pack);
    else set.delete(pack);
    update({ packs: PACKS.filter((p) => set.has(p)) });
  };
  return (
    <>
      <Switch
        label={t('ui-ext-opt-packs-auto')}
        description={navigator.languages.join(', ')}
        checked={auto}
        onChange={(on) => update({ packs: on ? null : active })}
      />
      <fieldset className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" disabled={auto}>
        <legend className="sr-only">{t('ui-ext-options-packs')}</legend>
        {PACKS.map((pack) => (
          <label
            key={pack}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm has-disabled:cursor-default has-disabled:opacity-60"
          >
            <input
              type="checkbox"
              className="size-4 accent-[var(--pw-accent)]"
              checked={active.includes(pack)}
              disabled={auto || pack === 'universal'}
              onChange={(e) => toggle(pack, e.target.checked)}
            />
            {t(`ui-ext-pack-${pack}`)}
          </label>
        ))}
      </fieldset>
    </>
  );
}

function Allowlist() {
  const { t } = useLocale();
  const { settings, update } = useSettings();
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);
  const inputId = useId();
  const add = (e: FormEvent) => {
    e.preventDefault();
    const host = normalizeHost(value);
    if (!host) {
      setError(true);
      return;
    }
    update({ allowlist: [...settings.allowlist.filter((h) => h !== host), host] });
    setValue('');
    setError(false);
  };
  return (
    <>
      <form onSubmit={add} className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={inputId} className="mb-1 block text-xs font-medium text-fg-muted">
            {t('ui-ext-allowlist-label')}
          </label>
          <input
            id={inputId}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(false);
            }}
            placeholder={t('ui-ext-allowlist-placeholder')}
            aria-invalid={error}
            aria-describedby={error ? `${inputId}-e` : undefined}
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-lg border border-line bg-surface-2 px-3 py-1.5 font-mono text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-accent-fg"
        >
          {t('ui-ext-allowlist-add')}
        </button>
      </form>
      {error ? (
        <p id={`${inputId}-e`} role="alert" className="mt-1.5 text-xs text-quarantine">
          {t('ui-ext-allowlist-invalid')}
        </p>
      ) : null}
      {settings.allowlist.length === 0 ? (
        <p className="mt-3 text-sm text-fg-muted">{t('ui-ext-allowlist-empty')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
          {settings.allowlist.map((host) => (
            <li key={host} className="flex items-center justify-between gap-2 px-3 py-1.5">
              <code className="truncate font-mono text-sm">{host}</code>
              <button
                type="button"
                aria-label={t('ui-ext-allowlist-remove', { host })}
                onClick={() => update({ allowlist: settings.allowlist.filter((h) => h !== host) })}
                className="rounded-md px-2 py-0.5 text-lg leading-none text-fg-muted hover:bg-surface-2"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const askBackground = async (msg: ToBackground) =>
  normalizeRecord(await browser.runtime.sendMessage(msg).catch(() => INITIAL_RECORD));

const STATE_ID: Record<DesktopState, string> = {
  off: 'ui-ext-desktop-state-off',
  absent: 'ui-ext-desktop-state-absent',
  not_running: 'ui-ext-desktop-state-not-running',
  incompatible: 'ui-ext-desktop-state-incompatible',
  running: 'ui-ext-desktop-state-running',
};

/** Link to the desktop app: on by default, found automatically (phase-4.md §4.4). */
function DesktopLink() {
  const { t } = useLocale();
  const { settings } = useSettings();
  const [state, setState] = useState<DesktopState | null>(null);
  const [busy, setBusy] = useState(false);
  const on = settings.linkDesktop;
  // Re-probe whenever the switch changes (the background also does, on the storage change).
  useEffect(() => {
    let live = true;
    void askBackground({ type: on ? 'native-probe' : 'native-status' }).then((r) => {
      if (live) setState(r.state);
    });
    return () => {
      live = false;
    };
  }, [on]);
  // The stored record is the truth: the probe above can start before the new switch value is
  // saved and answer for the old one, so follow what the background stores last.
  useEffect(() => {
    const onChange = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      const c = area === 'local' ? changes[NATIVE_KEY] : undefined;
      if (c) setState(normalizeRecord(c.newValue).state);
    };
    browser.storage.onChanged.addListener(onChange);
    return () => browser.storage.onChanged.removeListener(onChange);
  }, []);
  const check = async () => {
    setBusy(true);
    try {
      setState((await askBackground({ type: 'native-probe' })).state);
    } finally {
      setBusy(false);
    }
  };
  const button =
    'rounded-lg px-4 py-1.5 text-sm font-semibold disabled:cursor-default disabled:opacity-60';
  return (
    <div className="grid gap-3">
      <Toggle k="linkDesktop" id="link-desktop" />
      <p role="status" aria-live="polite" className="text-sm">
        {state ? t(STATE_ID[state]) : '…'}
      </p>
      {on ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={check}
            className={`${button} border border-line bg-surface-2`}
          >
            {t('ui-ext-desktop-check')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

type SessionArea = Parameters<typeof diagStore>[0];
const session = (browser.storage as unknown as { session?: SessionArea }).session;
const diagLog = session ? diagStore(session) : null;

/** Backend of the last `engine.ready` in the log, if any. */
function lastBackend(log: DiagLog): string | null {
  for (let i = log.events.length - 1; i >= 0; i--) {
    const ev = log.events[i];
    if (ev?.e === 'engine.ready') return ev.f.find(([k]) => k === 'backend')?.[1] ?? null;
  }
  return null;
}

/** Diagnostics export and bug report (docs/spec/diagnostics.md). */
function Diagnostics() {
  const { t } = useLocale();
  const { settings } = useSettings();
  const [text, setText] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const textId = useId();
  const build = async () => {
    const log = (await diagLog?.read()) ?? { events: [], dropped: 0 };
    const native = await askBackground({ type: 'native-status' });
    const report = buildReport({
      version: browser.runtime.getManifest().version,
      platform: platformOf(navigator as unknown as Parameters<typeof platformOf>[0]),
      generated: Date.now(),
      status: {
        enabled: settings.enabled,
        desktop: native.state,
        packs: effectivePacks(settings, navigator.languages),
        backend: lastBackend(log),
      },
      settings: {
        enabled: settings.enabled,
        guard_writes: settings.guardWrites,
        guard_paste: settings.guardPaste,
        pastejack: settings.pastejack,
        block_malicious_commands: settings.block_malicious_commands,
        warn_suspicious_commands: settings.warn_suspicious_commands,
        detect_secrets: settings.detect_secrets,
        detect_hidden_chars: settings.detect_hidden_chars,
        packs: settings.packs === null ? 'auto' : settings.packs,
        locale: settings.locale,
        theme: settings.theme,
        link_desktop: settings.linkDesktop,
        update_check: settings.updateCheck,
        allowlist: settings.allowlist.length,
      },
      log,
    });
    setText(report);
    setNote('');
  };
  const copy = async () => {
    if (text === null) return;
    try {
      await navigator.clipboard.writeText(text);
      setNote(t('ui-ext-diag-copied'));
    } catch {
      setNote(t('ui-ext-diag-copy-failed'));
    }
  };
  const download = () => {
    if (text === null) return;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = diagFileName(Date.now());
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const clear = async () => {
    await diagLog?.clear();
    setText(null);
    setNote(t('ui-ext-diag-cleared'));
  };
  const button = 'rounded-lg border border-line bg-surface-2 px-4 py-1.5 text-sm font-semibold';
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={build}
          className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-accent-fg"
        >
          {t('ui-ext-diag-export')}
        </button>
        <a href={ISSUE_URL} target="_blank" rel="noopener noreferrer" className={button}>
          {t('ui-ext-diag-report')}
        </a>
        <button type="button" onClick={clear} className={button}>
          {t('ui-ext-diag-clear')}
        </button>
      </div>
      {text !== null ? (
        <>
          <label htmlFor={textId} className="text-xs font-medium text-fg-muted">
            {t('ui-ext-diag-preview')}
          </label>
          <textarea
            id={textId}
            readOnly
            value={text}
            rows={12}
            spellCheck={false}
            className="w-full rounded-lg border border-line bg-surface-2 p-3 font-mono text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={copy} className={button}>
              {t('ui-ext-diag-copy')}
            </button>
            <button type="button" onClick={download} className={button}>
              {t('ui-ext-diag-download')}
            </button>
          </div>
        </>
      ) : null}
      <p role="status" aria-live="polite" className="text-sm text-fg-muted">
        {note}
      </p>
    </div>
  );
}

/** Name, version, links, and the update check (docs/spec/update-check.md). */
function About({ updates }: { updates: UpdateState }) {
  const { t, locale } = useLocale();
  const { status, busy, checkNow } = updates;
  const [checked, setChecked] = useState(false);
  const time = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const check = async () => {
    await checkNow();
    setChecked(true);
  };
  const link = 'rounded-lg border border-line bg-surface-2 px-4 py-1.5 text-sm font-semibold';
  let note = '';
  if (busy) note = t('ui-ext-update-checking');
  else if (checked && status?.failed) note = t('ui-ext-update-failed');
  else if (checked && status && !status.update) note = t('ui-ext-update-latest');
  return (
    <div className="grid gap-3">
      <div>
        <p className="font-semibold">
          {t('ui-ext-about-name')}{' '}
          <span className="font-normal text-fg-muted">
            {t('ui-ext-about-version', { version: browser.runtime.getManifest().version })}
          </span>
        </p>
        <p className="mt-1 text-sm text-fg-muted">{t('ui-ext-about-desc')}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className={link}>
          {t('ui-ext-about-repo')}
        </a>
        <a href={SITE_URL} target="_blank" rel="noopener noreferrer" className={link}>
          {t('ui-ext-about-site')}
        </a>
        <a href={ISSUE_URL} target="_blank" rel="noopener noreferrer" className={link}>
          {t('ui-ext-about-issue')}
        </a>
      </div>
      {status?.update ? <UpdateBanner update={status.update} /> : null}
      <div className="divide-y divide-line">
        <Toggle k="updateCheck" id="update-check" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={check}
          className="rounded-lg border border-line bg-surface-2 px-4 py-1.5 text-sm font-semibold disabled:cursor-default disabled:opacity-60"
        >
          {t('ui-ext-update-check-now')}
        </button>
        <p className="text-sm text-fg-muted" data-testid="update-checked-at">
          {status && status.checkedAt > 0
            ? t('ui-ext-update-last-checked', { time: time.format(status.checkedAt) })
            : t('ui-ext-update-never-checked')}
        </p>
      </div>
      <p role="status" aria-live="polite" className="text-sm text-fg-muted">
        {note}
      </p>
    </div>
  );
}

export function App() {
  const { t } = useLocale();
  const { settings } = useSettings();
  const updates = useUpdateStatus();
  const update = updates.status?.update;
  const off = !settings.enabled;
  return (
    <div className="min-h-screen bg-canvas text-fg">
      <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <header className="flex items-center gap-3">
          <ShieldMark className="size-10" />
          <div>
            <h1 className="text-xl font-bold tracking-tight">{t('ui-ext-options-title')}</h1>
            <p className="text-sm text-fg-muted">{t('ui-ext-options-privacy')}</p>
          </div>
        </header>
        {update ? (
          <p className="mt-4 rounded-[var(--radius-card)] border border-accent bg-surface-2 px-4 py-2 text-sm">
            <a href="#about" className="font-medium underline underline-offset-2">
              {t('ui-ext-update-available', { version: update.version })}
            </a>
          </p>
        ) : null}
        <main className="mt-6 grid gap-5">
          <Section title={t('ui-ext-options-protection')}>
            <div className="divide-y divide-line">
              <Toggle k="enabled" id="enabled" />
              <Toggle k="guardWrites" id="guard-writes" disabled={off} />
              <Toggle k="guardPaste" id="guard-paste" disabled={off} />
              <Toggle k="pastejack" id="pastejack" disabled={off} />
            </div>
          </Section>
          <Section title={t('ui-ext-options-strictness')}>
            <div className="divide-y divide-line">
              <Toggle k="block_malicious_commands" id="block-malicious" disabled={off} />
              <Toggle k="warn_suspicious_commands" id="warn-suspicious" disabled={off} />
              <Toggle k="detect_secrets" id="detect-secrets" disabled={off} />
              <Toggle k="detect_hidden_chars" id="detect-hidden" disabled={off} />
            </div>
          </Section>
          <Section title={t('ui-ext-options-packs')} description={t('ui-ext-options-packs-desc')}>
            <Packs />
          </Section>
          <Section
            title={t('ui-ext-options-appearance')}
            description={t('ui-ext-options-appearance-desc')}
          >
            <div className="flex flex-wrap gap-6">
              <LocaleSwitcher />
              <ThemeSwitcher />
            </div>
          </Section>
          <Section
            title={t('ui-ext-options-allowlist')}
            description={t('ui-ext-options-allowlist-desc')}
          >
            <Allowlist />
          </Section>
          <Section
            title={t('ui-ext-options-desktop')}
            description={t('ui-ext-options-desktop-desc')}
          >
            <DesktopLink />
          </Section>
          <Section title={t('ui-ext-diag-title')} description={t('ui-ext-diag-desc')}>
            <Diagnostics />
          </Section>
          <Section title={t('ui-ext-options-about')} anchor="about">
            <About updates={updates} />
          </Section>
        </main>
      </div>
    </div>
  );
}
