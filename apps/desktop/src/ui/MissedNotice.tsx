import { useT } from '@paste-warden/ui';
import { useEffect, useState } from 'react';
import { events, ipc, type MissedNotice, subscribe } from '../lib/ipc';
import { Button } from './controls';
import { useSettings } from './DesktopRoot';

function valid(n: unknown): n is MissedNotice {
  if (!n || typeof n !== 'object') return false;
  const m = n as Record<string, unknown>;
  return typeof m.title === 'string' && typeof m.body === 'string' && typeof m.atMs === 'number';
}

/** §4.8.5: asks once (the window may open after the event), then follows `missed-notice`. */
export function useMissedNotice(): [MissedNotice | null, () => void] {
  const [notice, setNotice] = useState<MissedNotice | null>(null);
  useEffect(() => {
    let live = true;
    let gotEvent = false;
    const stop = subscribe(() =>
      events.missedNotice((n) => {
        gotEvent = true;
        if (live && valid(n)) setNotice(n);
      }),
    );
    ipc
      .getMissedNotice()
      .then((n) => {
        if (live && !gotEvent && valid(n)) setNotice(n);
      })
      .catch(() => {});
    return () => {
      live = false;
      stop();
    };
  }, []);
  const dismiss = () => {
    setNotice(null);
    ipc.dismissMissedNotice().catch(() => {});
  };
  return [notice, dismiss];
}

/**
 * The notification Windows did not show, at the top of the settings window that opened in its
 * place: what happened, when, and a button to clear it. Text only (`textContent`), never HTML.
 */
export function MissedNoticeBanner() {
  const { settings } = useSettings();
  const t = useT();
  const [notice, dismiss] = useMissedNotice();
  if (!notice) return null;
  const time = new Date(notice.atMs).toLocaleTimeString();
  return (
    <section
      role="alert"
      data-missed-notice=""
      className="rounded-lg border-2 border-quarantine-line bg-quarantine-bg px-4 py-3"
    >
      <p className="text-xs font-semibold text-quarantine">
        {t(
          settings.platform === 'macos'
            ? 'ui-desktop-missed-heading-macos'
            : 'ui-desktop-missed-heading',
          { time },
        )}
      </p>
      <p className="mt-1 text-base font-bold text-fg">{notice.title}</p>
      {notice.body ? (
        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-fg">{notice.body}</p>
      ) : null}
      <Button variant="primary" className="mt-3" onClick={dismiss}>
        {t('ui-desktop-missed-dismiss')}
      </Button>
    </section>
  );
}
