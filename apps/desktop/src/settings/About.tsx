// "About": project info, links and the update check (docs/spec/update-check.md). Links go
// through `open_link(id)`: the page never passes a URL.
import { useLocale } from '@paste-warden/ui';
import { useEffect, useState } from 'react';
import {
  type CommandError,
  events,
  ipc,
  type LinkId,
  subscribe,
  toCommandError,
  type UpdateStatus,
} from '../lib/ipc';
import { Button, Switch } from '../ui/controls';
import { useSettings } from '../ui/DesktopRoot';
import { ErrorText } from './ErrorText';

export function About() {
  const { t, locale } = useLocale();
  const { settings, patch } = useSettings();
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [error, setError] = useState<CommandError | null>(null);
  const [asked, setAsked] = useState(false);

  useEffect(() => {
    // An event that arrives first is newer than the initial read.
    let heard = false;
    ipc
      .getUpdateStatus()
      .then((s) => {
        if (s && !heard) setStatus(s);
      })
      .catch(() => {});
    return subscribe(() =>
      events.updateState((s) => {
        heard = true;
        setStatus(s);
      }),
    );
  }, []);

  const guard = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toCommandError(e));
    }
  };
  const open = (id: LinkId) => guard(() => ipc.openLink(id));

  const toggle = (on: boolean) =>
    guard(async () => {
      await ipc.setUpdateCheck(on);
      patch({ updateCheck: on });
    });

  const checkNow = () =>
    guard(async () => {
      setAsked(true);
      await ipc.checkUpdateNow();
    });

  const checked =
    status?.lastCheckedMs != null
      ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
          new Date(status.lastCheckedMs),
        )
      : null;

  let line: string | null = null;
  if (status?.checking) line = t('ui-desktop-update-checking');
  else if (status?.latest) line = null;
  else if (status?.failed) line = t('ui-desktop-update-failed');
  else if (checked) line = t('ui-desktop-update-latest');
  else if (asked) line = t('ui-desktop-update-checking');

  return (
    <div className="grid gap-4 text-sm">
      <div>
        <p className="font-medium">
          {t('ui-desktop-about-version', { version: status?.current ?? '—' })}
        </p>
        <p className="text-fg-muted">{t('ui-desktop-about-tagline')}</p>
        <p className="mt-1 text-fg-muted">{t('ui-desktop-about-privacy')}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => open('repo')}>{t('ui-desktop-about-repo')}</Button>
        <Button onClick={() => open('site')}>{t('ui-desktop-about-site')}</Button>
        <Button onClick={() => open('issue')}>{t('ui-desktop-diag-report')}</Button>
      </div>

      {status?.latest && (
        <div role="status" className="grid gap-2 rounded-lg border border-accent bg-surface-2 p-3">
          <p className="font-medium">
            {t('ui-desktop-update-available', {
              latest: status.latest,
              current: status.current,
            })}
          </p>
          <p className="text-xs text-fg-muted">{t('ui-desktop-update-how')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => open('download')}>
              {status.hasDownload
                ? t('ui-desktop-update-download', { version: status.latest })
                : t('ui-desktop-update-open-page')}
            </Button>
            <Button onClick={() => open('release')}>{t('ui-desktop-update-notes')}</Button>
          </div>
        </div>
      )}

      <div>
        <Switch
          label={t('ui-desktop-update-auto')}
          description={t('ui-desktop-update-auto-desc')}
          checked={settings.updateCheck}
          onChange={toggle}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={checkNow} disabled={status?.checking}>
            {t('ui-desktop-update-check-now')}
          </Button>
          {line && (
            <span role="status" className="text-xs text-fg-muted">
              {line}
            </span>
          )}
        </div>
        {checked && (
          <p className="mt-1 text-xs text-fg-muted">
            {t('ui-desktop-update-last-checked', { time: checked })}
          </p>
        )}
      </div>

      <div>
        <Button
          variant="danger"
          onClick={() => {
            ipc.quit().catch(() => {});
          }}
        >
          {t('ui-desktop-quit')}
        </Button>
      </div>
      <ErrorText id="about-error" error={error} />
    </div>
  );
}
