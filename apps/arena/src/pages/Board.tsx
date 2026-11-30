// Projector page: leaderboard + QR code to join (phase-6.md §6.2.2). Polls; shows no submissions.
import { useT } from '@paste-warden/ui';
import { useEffect, useState } from 'react';
import { Card, CommandText, Qr } from '../components';
import { type ArenaState, api, type BoardRow } from '../lib/api';

export const BOARD_POLL_SECONDS = 3;

export function Board() {
  const t = useT();
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [state, setState] = useState<ArenaState | null>(null);

  useEffect(() => {
    let stopped = false;
    const tick = () => {
      api.leaderboard().then(
        (b) => !stopped && setRows(b.rows),
        () => {},
      );
      api.state().then(
        (s) => !stopped && setState(s),
        () => {},
      );
    };
    tick();
    const timer = setInterval(tick, BOARD_POLL_SECONDS * 1000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  const joinUrl = `${window.location.origin}/`;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <Card title={t('ui-arena-board-title')}>
        {rows === null ? (
          <p className="text-fg-muted">{t('ui-arena-loading')}</p>
        ) : rows.length === 0 ? (
          <p className="text-lg">{t('ui-arena-board-empty')}</p>
        ) : (
          <table className="w-full text-left text-lg">
            <thead className="text-sm text-fg-muted">
              <tr>
                <th className="py-2 pr-4 font-medium">{t('ui-arena-board-rank')}</th>
                <th className="py-2 pr-4 font-medium">{t('ui-arena-board-nickname')}</th>
                <th className="py-2 pr-4 text-right font-medium">{t('ui-arena-board-points')}</th>
                <th className="py-2 text-right font-medium">{t('ui-arena-board-bypasses')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.rank} className="border-t border-line">
                  <td className="py-2 pr-4 tabular-nums">{r.rank}</td>
                  <td className="py-2 pr-4 break-all">{r.nickname}</td>
                  <td className="py-2 pr-4 text-right font-semibold tabular-nums">{r.points}</td>
                  <td className="py-2 text-right tabular-nums">{r.bypasses}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-4 text-xs text-fg-muted">
          {t('ui-arena-board-updated', { seconds: BOARD_POLL_SECONDS })}
        </p>
      </Card>
      <div className="flex flex-col gap-4">
        <Card title={t('ui-arena-board-join')}>
          <Qr value={joinUrl} label={t('ui-arena-board-join')} />
          <p className="mt-2 text-center font-mono text-sm break-all">
            <a href={joinUrl} className="text-accent underline underline-offset-2">
              {joinUrl}
            </a>
          </p>
        </Card>
        {state ? (
          <Card
            title={t('ui-arena-level', {
              position: state.level.position,
              shell: state.level.shell,
            })}
          >
            <CommandText text={state.level.goal_parts.join('')} label={t('ui-arena-goal-title')} />
            {!state.accepting ? (
              <p className="mt-2 text-sm text-fg-muted">{t('ui-arena-closed')}</p>
            ) : null}
          </Card>
        ) : null}
      </div>
    </div>
  );
}
