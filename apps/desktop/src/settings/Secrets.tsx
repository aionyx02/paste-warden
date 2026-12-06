// Registered secrets (§4.7, detection-rules.md §5.1). The secret is typed into uncontrolled
// password inputs: it never lives in React state, is read once on submit, and both inputs are
// emptied right away, whether Rust accepts it or not. The list shows label, length and date only.
import { useLocale, useT } from '@paste-warden/ui';
import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import { type CommandError, ipc, type RegisteredSecret, toCommandError } from '../lib/ipc';
import { Button } from '../ui/controls';

type Field = 'secret' | 'confirm' | 'label';

const INPUT =
  'w-full rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-sm aria-[invalid=true]:border-quarantine';

/** Rust's answer while macOS would ask before PasteWarden may read its key (§4.9.1). */
const KEYCHAIN_NEEDED = 'ui-desktop-keychain-needed';

export function RegisterSecretForm({
  onRegistered,
  onKeychainNeeded,
}: {
  onRegistered: () => void;
  /** Registering needs the key and this build may not read it yet: show the keychain notice. */
  onKeychainNeeded?: () => void;
}) {
  const t = useT();
  const id = useId();
  const secretRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const labelRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<CommandError | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const secretEl = secretRef.current;
    const confirmEl = confirmRef.current;
    const labelEl = labelRef.current;
    if (!secretEl || !confirmEl || !labelEl) return;
    const secret = secretEl.value;
    const confirm = confirmEl.value;
    // Clear before the round trip so the secret is gone from the DOM even if Rust never answers.
    secretEl.value = '';
    confirmEl.value = '';
    setBusy(true);
    setDone(false);
    try {
      await ipc.registerSecret(secret, confirm, labelEl.value);
      labelEl.value = '';
      setError(null);
      setDone(true);
      onRegistered();
    } catch (err) {
      const next = toCommandError(err);
      if (next.messageId === KEYCHAIN_NEEDED && onKeychainNeeded) {
        onKeychainNeeded();
        return;
      }
      setError(next);
      (next.field === 'label' ? labelEl : secretEl).focus();
    } finally {
      setBusy(false);
    }
  };

  const errorFor = (field: Field | null) =>
    error && (error.field ?? null) === field ? error : null;
  const describe = (field: Field) => (errorFor(field) ? `${id}-${field}-e` : undefined);

  const fieldError = (field: Field | null) => {
    const e = errorFor(field);
    return e ? (
      <p id={`${id}-${field ?? 'form'}-e`} role="alert" className="mt-1 text-xs text-quarantine">
        {t(e.messageId, e.args)}
      </p>
    ) : null;
  };

  return (
    <form
      id="register-secret"
      onSubmit={submit}
      className="grid scroll-mt-6 gap-3 rounded-lg"
      autoComplete="off"
      noValidate
    >
      <div>
        <label htmlFor={`${id}-secret`} className="mb-1 block text-xs font-medium text-fg-muted">
          {t('ui-desktop-secrets-secret')}
        </label>
        <input
          ref={secretRef}
          id={`${id}-secret`}
          type="password"
          autoComplete="new-password"
          spellCheck={false}
          aria-invalid={errorFor('secret') !== null}
          aria-describedby={describe('secret')}
          className={`${INPUT} font-mono`}
        />
        {fieldError('secret')}
      </div>
      <div>
        <label htmlFor={`${id}-confirm`} className="mb-1 block text-xs font-medium text-fg-muted">
          {t('ui-desktop-secrets-confirm')}
        </label>
        <input
          ref={confirmRef}
          id={`${id}-confirm`}
          type="password"
          autoComplete="new-password"
          spellCheck={false}
          aria-invalid={errorFor('confirm') !== null}
          aria-describedby={describe('confirm')}
          className={`${INPUT} font-mono`}
        />
        {fieldError('confirm')}
      </div>
      <div>
        <label htmlFor={`${id}-label`} className="mb-1 block text-xs font-medium text-fg-muted">
          {t('ui-desktop-secrets-label')}
        </label>
        <input
          ref={labelRef}
          id={`${id}-label`}
          type="text"
          placeholder={t('ui-desktop-secrets-label-placeholder')}
          aria-invalid={errorFor('label') !== null}
          aria-describedby={describe('label')}
          className={INPUT}
        />
        {fieldError('label')}
      </div>
      {fieldError(null)}
      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" disabled={busy}>
          {t('ui-desktop-secrets-add')}
        </Button>
        {done ? (
          <span role="status" className="text-xs text-allow">
            {t('ui-desktop-secrets-added')}
          </span>
        ) : null}
      </div>
      <p className="text-xs leading-relaxed text-fg-muted">{t('ui-desktop-secrets-privacy')}</p>
      <p className="text-xs leading-relaxed text-fg-muted">
        {t('ui-desktop-secrets-keychain-note')}
      </p>
    </form>
  );
}

function SecretRow({ secret, onRemoved }: { secret: RegisteredSecret; onRemoved: () => void }) {
  const t = useT();
  const { locale } = useLocale();
  const [confirming, setConfirming] = useState(false);
  const label = secret.label.trim() || t('registered-untitled');
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(
    new Date(secret.createdAtMs),
  );
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{label}</p>
        <p className="text-xs text-fg-muted">
          {t('ui-desktop-secrets-meta', { length: secret.length, date })}
        </p>
      </div>
      {confirming ? (
        <div className="flex gap-2">
          <Button
            variant="danger"
            onClick={() => {
              ipc
                .removeSecret(secret.id)
                .then(onRemoved)
                .catch(() => {});
            }}
          >
            {t('ui-desktop-secrets-remove-confirm')}
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            {t('ui-desktop-cancel')}
          </Button>
        </div>
      ) : (
        <Button
          variant="ghost"
          aria-label={t('ui-desktop-secrets-remove-label', { label })}
          onClick={() => setConfirming(true)}
        >
          {t('ui-desktop-secrets-remove')}
        </Button>
      )}
    </li>
  );
}

/// Clears every registered secret (keeps the key). The way out when the keyring lost the key
/// while secrets.json still has entries (`store-error-key-missing`), §5.1.
function ForgetSecrets({ onForgotten }: { onForgotten: () => void }) {
  const t = useT();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);
  return (
    <div className="grid gap-2">
      <p className="text-xs leading-relaxed text-fg-muted">{t('ui-desktop-secrets-forget-desc')}</p>
      {confirming ? (
        <div className="flex gap-2">
          <Button
            variant="danger"
            onClick={() => {
              ipc
                .forgetSecrets()
                .then(() => {
                  setConfirming(false);
                  setError(null);
                  onForgotten();
                })
                .catch((err) => setError(toCommandError(err)));
            }}
          >
            {t('ui-desktop-secrets-forget-confirm')}
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            {t('ui-desktop-cancel')}
          </Button>
        </div>
      ) : (
        <div>
          <Button variant="ghost" onClick={() => setConfirming(true)}>
            {t('ui-desktop-secrets-forget')}
          </Button>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-xs text-quarantine">
          {t(error.messageId, error.args)}
        </p>
      ) : null}
    </div>
  );
}

/**
 * macOS (phase-4.md §4.9.1): a self-signed app is asked once per build before it may read its
 * keychain item. Rust reads quietly and, when macOS would ask, waits here: why the key is needed,
 * exactly which item, and what the macOS window will look like. Only Continue makes macOS ask.
 */
export function KeychainNotice({
  pending,
  onUnlocked,
  onFailed,
}: {
  /** A registration waits for this (Rust keeps the secret, zeroized; nothing to type again). */
  pending: boolean;
  /** Unlocked; `registerError` is why the waiting registration failed, if it did. */
  onUnlocked: (registerError: CommandError | null) => void;
  onFailed: () => void;
}) {
  const t = useT();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const parts = [
    ['ui-desktop-keychain-why-title', 'ui-desktop-keychain-why'],
    ['ui-desktop-keychain-scope-title', 'ui-desktop-keychain-scope'],
    ['ui-desktop-keychain-prompt-title', 'ui-desktop-keychain-prompt'],
    ['ui-desktop-keychain-update-title', 'ui-desktop-keychain-update'],
  ] as const;
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="grid gap-3 rounded-lg border border-warn-line bg-warn-bg p-4"
    >
      <h3 id={`${id}-title`} className="text-sm font-semibold">
        {t('ui-desktop-keychain-title')}
      </h3>
      <p className="text-sm">{t('ui-desktop-keychain-paused')}</p>
      {pending ? <p className="text-sm">{t('ui-desktop-keychain-pending')}</p> : null}
      <dl className="grid gap-2">
        {parts.map(([title, body]) => (
          <div key={title}>
            <dt className="text-xs font-semibold">{t(title)}</dt>
            <dd className="text-xs leading-relaxed text-fg-muted">{t(body)}</dd>
          </div>
        ))}
      </dl>
      {denied ? (
        <p role="alert" className="text-xs text-quarantine">
          {t('ui-desktop-keychain-denied')}
        </p>
      ) : null}
      <div>
        <Button
          variant="primary"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            ipc
              .unlockKeychain()
              .then((registerError) => {
                setDenied(false);
                onUnlocked(registerError ? toCommandError(registerError) : null);
              })
              .catch(() => {
                setDenied(true);
                // A key that turned out missing or corrupt is a different state: reload it.
                onFailed();
              })
              .finally(() => setBusy(false));
          }}
        >
          {t('ui-desktop-keychain-continue')}
        </Button>
      </div>
    </section>
  );
}

export function SecretsManager() {
  const t = useT();
  const [secrets, setSecrets] = useState<RegisteredSecret[] | null>(null);
  const [loadError, setLoadError] = useState<CommandError | null>(null);
  // A registration submitted while the keychain needed consent, and how it ended.
  const [pending, setPending] = useState(false);
  const [pendingOutcome, setPendingOutcome] = useState<'done' | CommandError | null>(null);

  const refresh = useCallback(() => {
    ipc
      .listSecrets()
      .then((list) => {
        setSecrets(list);
        setLoadError(null);
      })
      .catch((err) => setLoadError(toCommandError(err)));
  }, []);

  useEffect(refresh, [refresh]);

  if (loadError?.messageId === KEYCHAIN_NEEDED) {
    return (
      <div id="secrets-list" className="grid scroll-mt-6 gap-5">
        <KeychainNotice
          pending={pending}
          onUnlocked={(registerError) => {
            if (pending) setPendingOutcome(registerError ?? 'done');
            setPending(false);
            refresh();
          }}
          onFailed={refresh}
        />
        <div className="grid gap-2">
          <p className="text-xs leading-relaxed text-fg-muted">
            {t('ui-desktop-keychain-forget-hint')}
          </p>
          <ForgetSecrets
            onForgotten={() => {
              setPending(false);
              refresh();
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      {pendingOutcome === 'done' ? (
        <p role="status" className="text-sm text-allow">
          {t('ui-desktop-keychain-pending-done')}
        </p>
      ) : pendingOutcome ? (
        <p role="alert" className="text-sm text-quarantine">
          {t(pendingOutcome.messageId, pendingOutcome.args)}
        </p>
      ) : null}
      <RegisterSecretForm
        onRegistered={() => {
          setPendingOutcome(null);
          refresh();
        }}
        onKeychainNeeded={() => {
          setPending(true);
          setPendingOutcome(null);
          refresh();
        }}
      />
      <div id="secrets-list" className="scroll-mt-6">
        <h3 className="text-sm font-semibold">{t('ui-desktop-secrets-list')}</h3>
        {loadError ? (
          <p role="alert" className="mt-2 text-sm text-quarantine">
            {t(loadError.messageId, loadError.args)}
          </p>
        ) : secrets === null ? null : secrets.length === 0 ? (
          <p className="mt-2 text-sm text-fg-muted">{t('ui-desktop-secrets-none')}</p>
        ) : (
          <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
            {secrets.map((s) => (
              <SecretRow key={s.id} secret={s} onRemoved={refresh} />
            ))}
          </ul>
        )}
      </div>
      {loadError?.messageId === 'store-error-key-missing' || (secrets?.length ?? 0) > 0 ? (
        <ForgetSecrets onForgotten={refresh} />
      ) : null}
    </div>
  );
}
