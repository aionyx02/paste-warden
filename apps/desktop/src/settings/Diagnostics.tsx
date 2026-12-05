// Diagnostics export and bug reports (docs/spec/diagnostics.md): the user sees exactly what
// would be shared, then copies or saves it and attaches it to a GitHub issue themselves.
import { useT } from '@paste-warden/ui';
import { useState } from 'react';
import { type CommandError, ipc, toCommandError } from '../lib/ipc';
import { Button } from '../ui/controls';
import { ErrorText } from './ErrorText';

type Done = { id: string; args?: Record<string, string> } | null;

export function Diagnostics() {
  const t = useT();
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<CommandError | null>(null);
  const [done, setDone] = useState<Done>(null);

  const run = async (fn: () => Promise<Done>) => {
    setError(null);
    setDone(null);
    try {
      setDone(await fn());
    } catch (e) {
      setError(toCommandError(e));
    }
  };

  const load = () =>
    run(async () => {
      setText(await ipc.exportDiagnostics());
      return null;
    });

  return (
    <div className="grid gap-3 text-sm">
      <p className="text-fg-muted">{t('ui-desktop-diag-privacy')}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={load}>
          {text === null ? t('ui-desktop-diag-show') : t('ui-desktop-diag-refresh')}
        </Button>
        <Button
          onClick={() =>
            run(async () => {
              await ipc.openIssuePage();
              return { id: 'ui-desktop-diag-opened' };
            })
          }
        >
          {t('ui-desktop-diag-report')}
        </Button>
      </div>
      {text !== null && (
        <>
          <textarea
            readOnly
            aria-label={t('ui-desktop-diag-preview')}
            value={text}
            rows={12}
            spellCheck={false}
            className="w-full rounded-lg border border-line bg-surface-2 p-2 font-mono text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() =>
                run(async () => {
                  await navigator.clipboard.writeText(text);
                  return { id: 'ui-desktop-diag-copied' };
                })
              }
            >
              {t('ui-desktop-diag-copy')}
            </Button>
            <Button
              onClick={() =>
                run(async () => ({
                  id: 'ui-desktop-diag-saved',
                  args: { path: await ipc.saveDiagnostics(text) },
                }))
              }
            >
              {t('ui-desktop-diag-save')}
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                run(async () => {
                  await ipc.clearDiagnostics();
                  setText(await ipc.exportDiagnostics());
                  return { id: 'ui-desktop-diag-cleared' };
                })
              }
            >
              {t('ui-desktop-diag-clear')}
            </Button>
          </div>
        </>
      )}
      {done && (
        <p role="status" className="text-xs text-fg-muted">
          {t(done.id, done.args)}
        </p>
      )}
      <ErrorText id="diag-error" error={error} />
    </div>
  );
}
