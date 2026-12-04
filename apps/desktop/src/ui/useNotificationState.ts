import { useEffect, useState } from 'react';
import { events, ipc, NOTIFICATION_STATES, type NotificationState, subscribe } from '../lib/ipc';

function parse(value: unknown): NotificationState | null {
  return typeof value === 'string' && (NOTIFICATION_STATES as readonly string[]).includes(value)
    ? (value as NotificationState)
    : null;
}

/** §4.8.5: asks once, then follows `notification-state`. `null` until Rust answers. */
export function useNotificationState(): NotificationState | null {
  const [state, setState] = useState<NotificationState | null>(null);
  useEffect(() => {
    let live = true;
    let gotEvent = false;
    const stop = subscribe(() =>
      events.notificationState((s) => {
        gotEvent = true;
        if (live) setState(parse(s));
      }),
    );
    ipc
      .getNotificationState()
      .then((s) => {
        if (live && !gotEvent) setState(parse(s));
      })
      .catch(() => {});
    return () => {
      live = false;
      stop();
    };
  }, []);
  return state;
}
