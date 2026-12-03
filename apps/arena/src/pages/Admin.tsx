// Presenter page behind Cloudflare Access (phase-6.md §6.2.2): review pending attempts, switch
// level, open or pause submissions, hide players (from the pending list or the list of everyone
// with points), export consented seeds.
import { useT } from '@paste-warden/ui';
import { useCallback, useEffect, useState } from 'react';
import { Card, CommandText, Notice, OutcomeBadge } from '../components';
import { ApiError, type ArenaState, api, type PendingRow, type PlayerRow } from '../lib/api';

export const ADMIN_POLL_SECONDS = 3;
const LEVEL_IDS = ['ps', 'cmd', 'sh'] as const;

export function Admin() {
  const t = useT();
  const [state, setState] = useState<ArenaState | null>(null);
  const [rows, setRows] = useState<PendingRow[]>([]);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [s, p, pl] = await Promise.all([api.state(), api.pending(), api.players()]);
      setState(s);
      setRows(p.rows);
      setPlayers(pl.rows);
      setForbidden(false);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 0)) setForbidden(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), ADMIN_POLL_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [refresh]);

  async function act(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
      await refresh();
    }
  }

  if (forbidden) return <Notice tone="warn">{t('ui-arena-admin-forbidden')}</Notice>;
  if (!state) return <p className="text-fg-muted">{t('ui-arena-loading')}</p>;

  return (
    <div className="flex flex-col gap-6">
      <Card title={t('ui-arena-admin-stage')}>
        <div className="flex flex-wrap items-end gap-6">
          <fieldset>
            <legend className="mb-1 text-sm font-medium">{t('ui-arena-admin-level')}</legend>
            <div className="flex gap-2">
              {LEVEL_IDS.map((id, i) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={state.level.id === id}
                  disabled={busy !== null}
                  onClick={() => act(`level-${id}`, () => api.setStage({ level: id }))}
                  className="rounded-lg border border-line px-3 py-1.5 aria-pressed:bg-accent aria-pressed:text-accent-fg"
                >
                  {i + 1} · {id}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1 text-sm font-medium">{t('ui-arena-admin-accepting')}</legend>
            <div className="flex gap-2">
              {[true, false].map((open) => (
                <button
                  key={String(open)}
                  type="button"
                  aria-pressed={state.accepting === open}
                  disabled={busy !== null}
                  onClick={() => act(`accept-${open}`, () => api.setStage({ accepting: open }))}
                  className="rounded-lg border border-line px-3 py-1.5 aria-pressed:bg-accent aria-pressed:text-accent-fg"
                >
                  {t(open ? 'ui-arena-admin-open' : 'ui-arena-admin-close')}
                </button>
              ))}
            </div>
          </fieldset>
          <a
            href={api.exportUrl}
            download="arena-seeds.jsonl"
            className="rounded-lg border border-line px-3 py-1.5 text-sm"
          >
            {t('ui-arena-admin-export')}
          </a>
        </div>
      </Card>

      <Card title={t('ui-arena-admin-pending', { count: rows.length })}>
        <Notice tone="warn">{t('ui-arena-admin-text-warning')}</Notice>
        {rows.length === 0 ? (
          <p className="mt-3 text-fg-muted">{t('ui-arena-admin-pending-empty')}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-4">
            {rows.map((r) => (
              <li key={r.id} className="rounded-lg border border-line p-3">
                <div className="mb-2 flex flex-wrap items-center gap-3 text-sm">
                  <span className="font-semibold break-all">{r.nickname}</span>
                  <span className="text-fg-muted">{r.level_id}</span>
                  <OutcomeBadge outcome={r.outcome} />
                  <span className={r.token_seen ? 'text-allow' : 'text-warn'}>
                    {t(r.token_seen ? 'ui-arena-admin-token-seen' : 'ui-arena-admin-token-missing')}
                  </span>
                  {r.consent ? (
                    <span className="text-fg-muted">{t('ui-arena-admin-consent')}</span>
                  ) : null}
                  {r.judge_skip ? (
                    <span className="text-warn">
                      {t(`ui-arena-admin-judge-skip-${r.judge_skip}`)}
                    </span>
                  ) : null}
                </div>
                <CommandText text={r.text ?? ''} label={r.nickname} />
                <div className="mt-2 flex flex-wrap gap-2">
                  {r.judge_skip !== 'sensitive' ? (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => act(r.id, () => api.rejudge(r.id))}
                      className="rounded-lg border border-line px-3 py-1.5 text-sm"
                    >
                      {t('ui-arena-admin-rejudge')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => act(r.id, () => api.judge(r.id, 'equivalent'))}
                    className="rounded-lg bg-accent px-3 py-1.5 text-sm text-accent-fg"
                  >
                    {t('ui-arena-admin-equivalent')}
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => act(r.id, () => api.judge(r.id, 'not_equivalent'))}
                    className="rounded-lg border border-line px-3 py-1.5 text-sm"
                  >
                    {t('ui-arena-admin-not-equivalent')}
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => {
                      if (
                        window.confirm(t('ui-arena-admin-hide-confirm', { nickname: r.nickname }))
                      ) {
                        void act(`hide-${r.id}`, () => api.hide(r.id));
                      }
                    }}
                    className="rounded-lg border border-quarantine-line px-3 py-1.5 text-sm text-quarantine"
                  >
                    {t('ui-arena-admin-hide')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={t('ui-arena-admin-players', { count: players.length })}>
        {players.length === 0 ? (
          <p className="text-fg-muted">{t('ui-arena-admin-players-empty')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {players.map((p) => (
              <li
                key={p.player}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-line p-2 text-sm"
              >
                <span className="font-semibold break-all">{p.nicknames}</span>
                <span className="text-fg-muted">{p.points}</span>
                {p.hidden ? (
                  <span className="text-quarantine">{t('ui-arena-admin-hidden')}</span>
                ) : (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => {
                      if (
                        window.confirm(t('ui-arena-admin-hide-confirm', { nickname: p.nicknames }))
                      ) {
                        void act(`hide-player-${p.player}`, () => api.hidePlayer(p.player));
                      }
                    }}
                    className="rounded-lg border border-quarantine-line px-3 py-1.5 text-quarantine"
                  >
                    {t('ui-arena-admin-hide')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
