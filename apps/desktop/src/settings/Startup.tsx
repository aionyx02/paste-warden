// Launch at login and running in the background (phase-4.md §4.11). The OS keeps the
// login-item state, so the switch shows what the OS reports, also after a change made there.
import { useT } from '@paste-warden/ui';
import { useEffect, useState } from 'react';
import { type CommandError, ipc, type Platform, toCommandError } from '../lib/ipc';
import { Switch } from '../ui/controls';

export function StartupSettings({ platform }: { platform: Platform }) {
  const t = useT();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);

  useEffect(() => {
    ipc
      .getAutostart()
      .then(setEnabled)
      .catch((err) => setError(toCommandError(err)));
  }, []);

  const change = (next: boolean) => {
    setBusy(true);
    setError(null);
    ipc
      .setAutostart(next)
      .then(setEnabled)
      .catch((err) => {
        setError(toCommandError(err));
        ipc
          .getAutostart()
          .then(setEnabled)
          .catch(() => {});
      })
      .finally(() => setBusy(false));
  };

  return (
    <div className="grid gap-2">
      <Switch
        label={t('ui-desktop-autostart')}
        description={t('ui-desktop-autostart-desc')}
        checked={enabled ?? false}
        disabled={enabled === null || busy}
        onChange={change}
      />
      {error ? (
        <p role="alert" className="text-xs text-quarantine">
          {t(error.messageId, error.args)}
        </p>
      ) : null}
      <p className="text-xs leading-relaxed text-fg-muted">
        {t('ui-desktop-background', { platform })}
      </p>
    </div>
  );
}
