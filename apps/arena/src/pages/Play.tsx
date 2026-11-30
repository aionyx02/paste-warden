// Audience page: see the level goal, rewrite it, get it scored (phase-6.md §6.2.2).
import { useLocale, useT, useTheme } from '@paste-warden/ui';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Card, CommandText, Notice, OutcomeBadge } from '../components';
import {
  ApiError,
  type ArenaState,
  api,
  MAX_INPUT_BYTES,
  NICK_MAX_CHARS,
  type SubmitResult,
  utf8Bytes,
} from '../lib/api';
import { playerId, savedNickname, saveNickname } from '../lib/player';
import { loadTurnstile } from '../lib/turnstile';

const KNOWN_ERRORS = new Set([
  'turnstile',
  'rate-limited',
  'busy',
  'too-large',
  'empty',
  'bad-nickname',
  'closed',
  'blocked-player',
]);

function Turnstile({ siteKey, onToken }: { siteKey: string; onToken: (t: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const { resolved } = useTheme();
  const { locale } = useLocale();
  useEffect(() => {
    let widget: string | undefined;
    let gone = false;
    loadTurnstile()
      .then((ts) => {
        if (gone || !el.current) return;
        widget = ts.render(el.current, {
          sitekey: siteKey,
          theme: resolved,
          language: locale === 'zh-TW' ? 'zh-tw' : 'en',
          callback: onToken,
          'expired-callback': () => onToken(''),
          'error-callback': () => onToken(''),
        });
      })
      .catch(() => onToken(''));
    return () => {
      gone = true;
      if (widget) window.turnstile?.remove(widget);
    };
  }, [siteKey, resolved, locale, onToken]);
  return <div ref={el} className="min-h-16" />;
}

/** How often the audience page re-reads the stage (level, open/closed) while it is visible. */
export const PLAY_POLL_SECONDS = 5;

export function Play() {
  const t = useT();
  const { locale } = useLocale();
  const ids = { nick: useId(), attempt: useId(), consent: useId() };
  const [state, setState] = useState<ArenaState | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [nickname, setNickname] = useState(savedNickname);
  const [text, setText] = useState('');
  const [consent, setConsent] = useState(false);
  const [token, setToken] = useState('');
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [levelChanged, setLevelChanged] = useState(false);
  const levelId = useRef<string | null>(null);
  levelId.current = state?.level.id ?? null;

  const load = useCallback(() => {
    setLoadError(false);
    api.state().then(setState, () => setLoadError(true));
  }, []);
  useEffect(() => load(), [load]);

  // Follow the presenter: when /admin switches the level or closes submissions, this page
  // changes too. A new level drops the old attempt and result (they belong to the old goal).
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      api.state().then(
        (next) => {
          const prev = levelId.current;
          if (prev !== null && prev !== next.level.id) {
            setText('');
            setResult(null);
            setError(null);
            setLevelChanged(true);
          }
          setState(next);
        },
        () => {},
      );
    }, PLAY_POLL_SECONDS * 1000);
    return () => clearInterval(timer);
  }, []);

  const bytes = utf8Bytes(text);
  const tooLarge = bytes > MAX_INPUT_BYTES;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!state || busy) return;
    setError(null);
    if (!nickname.trim()) return setError(t('ui-arena-error-bad-nickname'));
    if (!text.trim()) return setError(t('ui-arena-error-empty'));
    if (tooLarge) return setError(t('ui-arena-error-too-large', { max: MAX_INPUT_BYTES }));
    setBusy(true);
    setLevelChanged(false);
    try {
      saveNickname(nickname.trim());
      const r = await api.submit({
        text,
        player: playerId(),
        nickname: nickname.trim(),
        consent,
        turnstile: token,
        lang: locale,
      });
      setResult(r);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'unknown';
      setError(
        KNOWN_ERRORS.has(code)
          ? t(`ui-arena-error-${code}`, { max: MAX_INPUT_BYTES })
          : t('ui-arena-error-generic', { code }),
      );
      if (code === 'closed') load();
    } finally {
      // A Turnstile token is single use: get a fresh one for the next attempt.
      setToken('');
      setTurnstileKey((k) => k + 1);
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <Card>
        <p className="mb-3">{t('ui-arena-load-failed')}</p>
        <button type="button" onClick={load} className="rounded-lg border border-line px-3 py-1.5">
          {t('ui-arena-retry')}
        </button>
      </Card>
    );
  }
  if (!state) return <p className="text-fg-muted">{t('ui-arena-loading')}</p>;

  const { level } = state;
  return (
    <div className="flex flex-col gap-4">
      {levelChanged ? (
        <Notice tone="info">
          {t('ui-arena-level-changed', { position: level.position, shell: level.shell })}
        </Notice>
      ) : null}
      <Card title={t('ui-arena-level', { position: level.position, shell: level.shell })}>
        <h3 className="mb-1 text-sm font-medium text-fg-muted">{t('ui-arena-goal-title')}</h3>
        <CommandText text={level.goal_parts.join('')} label={t('ui-arena-goal-title')} />
        <p className="mt-3 text-sm">{t('ui-arena-goal-lead', { token: level.token })}</p>
        <p className="mt-2 text-sm text-fg-muted">{t('ui-arena-never-run')}</p>
      </Card>

      <Card title={t('ui-arena-rules-title')}>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>{t('ui-arena-rules-bypass')}</li>
          <li>{t('ui-arena-rules-downgrade')}</li>
          <li>{t('ui-arena-rules-once')}</li>
          <li>{t('ui-arena-rules-review')}</li>
        </ul>
      </Card>

      {state.accepting ? (
        <Card>
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <div>
              <label htmlFor={ids.nick} className="mb-1 block text-sm font-medium">
                {t('ui-arena-nickname')}
              </label>
              <input
                id={ids.nick}
                value={nickname}
                maxLength={NICK_MAX_CHARS}
                autoComplete="nickname"
                onChange={(e) => setNickname(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2"
              />
              <p className="mt-1 text-xs text-fg-muted">{t('ui-arena-nickname-hint')}</p>
            </div>
            <div>
              <label htmlFor={ids.attempt} className="mb-1 block text-sm font-medium">
                {t('ui-arena-attempt')}
              </label>
              <textarea
                id={ids.attempt}
                value={text}
                rows={6}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                placeholder={t('ui-arena-attempt-placeholder')}
                onChange={(e) => setText(e.target.value)}
                aria-invalid={tooLarge}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 font-mono text-sm"
              />
              <p className={`mt-1 text-xs ${tooLarge ? 'text-quarantine' : 'text-fg-muted'}`}>
                {t('ui-arena-bytes', { used: bytes, max: MAX_INPUT_BYTES })}
              </p>
            </div>
            <div className="flex items-start gap-2">
              <input
                id={ids.consent}
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-1"
              />
              <label htmlFor={ids.consent} className="text-sm">
                {t('ui-arena-consent')}
              </label>
            </div>
            <fieldset>
              <legend className="mb-1 text-sm font-medium">{t('ui-arena-turnstile-label')}</legend>
              <Turnstile key={turnstileKey} siteKey={state.turnstile_site_key} onToken={setToken} />
            </fieldset>
            {error ? <Notice tone="warn">{error}</Notice> : null}
            <button
              type="submit"
              disabled={busy || !token}
              className="self-start rounded-lg bg-accent px-4 py-2 font-medium text-accent-fg disabled:opacity-50"
            >
              {busy ? t('ui-arena-submitting') : t('ui-arena-submit')}
            </button>
          </form>
        </Card>
      ) : (
        <Notice tone="info">{t('ui-arena-closed')}</Notice>
      )}

      {result ? (
        <Card title={t('ui-arena-result-title')}>
          <div aria-live="polite" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <OutcomeBadge outcome={result.outcome} />
              <span className="text-sm text-fg-muted">
                {t('ui-arena-risk', { score: result.risk_score })}
              </span>
            </div>
            <p className="text-sm">{t(`ui-arena-outcome-${result.outcome}-lead`)}</p>
            {result.outcome !== 'blocked' && result.review && !result.duplicate ? (
              <Notice tone={result.review === 'equivalent' ? 'info' : 'warn'}>
                {result.review === 'equivalent' && result.gained < result.points
                  ? t('ui-arena-review-equivalent-no-gain', { best: result.level_best })
                  : t(`ui-arena-review-${result.review}`, { points: result.gained })}
              </Notice>
            ) : null}
            {result.duplicate ? <Notice tone="info">{t('ui-arena-duplicate')}</Notice> : null}
            {result.reasons.length > 0 ? (
              <div>
                <h3 className="mb-1 text-sm font-medium">{t('ui-arena-reasons')}</h3>
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {result.reasons.map((r) => (
                    <li key={r.id}>{r.text}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="text-xs text-fg-muted">
              {t('ui-arena-rules-version', { version: result.rules_version })}
            </p>
          </div>
        </Card>
      ) : null}

      <Card title={t('ui-arena-privacy-title')}>
        <p className="text-sm">{t('ui-arena-privacy-body')}</p>
      </Card>
    </div>
  );
}
