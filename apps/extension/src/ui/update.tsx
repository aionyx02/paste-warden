// "New version" banner and state for the popup and the options page (docs/spec/update-check.md).
// Never pops anything up: shown only while one of these pages is open.
import { useLocale } from '@paste-warden/ui';
import { useCallback, useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import type { ToBackground } from '../lib/messages';
import {
  isNewer,
  normalizeStatus,
  normalizeUpdate,
  UPDATE_KEY,
  type UpdateInfo,
  type UpdateStatus,
  updateStepsUrl,
} from '../lib/update';

const ask = async (msg: ToBackground): Promise<UpdateStatus | null> => {
  try {
    return normalizeStatus(await browser.runtime.sendMessage(msg));
  } catch {
    return null;
  }
};

export interface UpdateState {
  status: UpdateStatus | null;
  busy: boolean;
  /** "Check now": runs even with automatic checks off (user-initiated). */
  checkNow: () => Promise<void>;
}

/** Asks the background on open (which checks if one is due); follows later results. */
export function useUpdateStatus(): UpdateState {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void ask({ type: 'update-status' }).then((s) => {
      if (live && s) setStatus(s);
    });
    const current = browser.runtime.getManifest().version;
    const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area !== 'local' || !changes[UPDATE_KEY]) return;
      const r = normalizeUpdate(changes[UPDATE_KEY].newValue);
      const update = r.latest && isNewer(r.latest.version, current) ? r.latest : null;
      setStatus((s) => (s ? { ...s, checkedAt: r.checkedAt, update } : s));
    };
    browser.storage.onChanged.addListener(listener);
    return () => {
      live = false;
      browser.storage.onChanged.removeListener(listener);
    };
  }, []);
  const checkNow = useCallback(async () => {
    setBusy(true);
    try {
      const s = await ask({ type: 'update-check' });
      setStatus(s ?? ((prev) => (prev ? { ...prev, failed: true } : prev)));
    } finally {
      setBusy(false);
    }
  }, []);
  return { status, busy, checkNow };
}

const link = 'font-semibold underline underline-offset-2 hover:no-underline';

/** "New version vX.Y.Z · Download · How to update". */
export function UpdateBanner({
  update,
  className = '',
}: {
  update: UpdateInfo;
  className?: string;
}) {
  const { t, locale } = useLocale();
  const firefox = import.meta.env.BROWSER === 'firefox';
  return (
    <section
      role="status"
      data-testid="update-banner"
      className={`rounded-[var(--radius-card)] border border-accent bg-surface-2 px-3 py-2 text-sm ${className}`}
    >
      <p className="font-medium">{t('ui-ext-update-available', { version: update.version })}</p>
      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {/* No Firefox build in the releases yet: the release page instead of the zip. */}
        <a
          href={firefox ? update.release : update.download}
          target="_blank"
          rel="noopener noreferrer"
          className={link}
        >
          {t('ui-ext-update-download')}
        </a>
        <a
          href={updateStepsUrl(locale, firefox)}
          target="_blank"
          rel="noopener noreferrer"
          className={link}
        >
          {t('ui-ext-update-steps')}
        </a>
        <a href={update.release} target="_blank" rel="noopener noreferrer" className={link}>
          {t('ui-ext-update-notes')}
        </a>
      </p>
    </section>
  );
}
