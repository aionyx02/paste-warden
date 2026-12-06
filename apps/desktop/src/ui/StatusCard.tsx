import { useT } from '@paste-warden/ui';
import { useState } from 'react';
import {
  AREAS,
  type Capability,
  ipc,
  type NotificationState,
  type ProtectionStatus,
  REASONS,
  type Reason,
} from '../lib/ipc';
import { Button, cx } from './controls';
import { useSettings } from './DesktopRoot';
import { useNotificationState } from './useNotificationState';

const ACCESSIBILITY_REASONS: readonly string[] = [
  'no-accessibility',
  'no-accessibility-after-update',
] satisfies Reason[];

export function isReason(value: string | null): value is Reason {
  return value !== null && (REASONS as readonly string[]).includes(value);
}

/** One status message per Reason (§4.9.4); unknown ids get a generic line, never the raw id. */
export function reasonMessageId(reason: string | null): string | null {
  if (reason === null) return null;
  return isReason(reason) ? `ui-desktop-status-${reason}` : 'ui-desktop-status-unknown';
}

/** Reasons a restart can fix (phase-4.md §4.4): the hook is gone, or the host never started. */
const RESTART_REASONS: readonly string[] = ['hook-lost', 'host-failed'] satisfies Reason[];

/** Whether any area is down for a reason that restarting PasteWarden can fix. */
export function needsRestart(status: ProtectionStatus): boolean {
  return AREAS.some((area) => {
    const cap = status[area];
    return cap.state !== 'active' && cap.reason !== null && RESTART_REASONS.includes(cap.reason);
  });
}

export function RestartButton() {
  const t = useT();
  return (
    <Button
      variant="primary"
      className="mt-2"
      onClick={() => {
        ipc.restart().catch(() => {});
      }}
    >
      {t('ui-desktop-restart')}
    </Button>
  );
}

const BADGE: Record<Capability['state'], string> = {
  active: 'border-allow-line bg-allow-bg text-allow',
  degraded: 'border-warn-line bg-warn-bg text-warn',
  unavailable: 'border-quarantine-line bg-quarantine-bg text-quarantine',
};

/** The GUI-only steps for re-adding PasteWarden under Accessibility (§4.9.1, roadmap §8). */
export function ReauthorizeSteps() {
  const t = useT();
  return (
    <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-fg">
      {[1, 2, 3, 4].map((n) => (
        <li key={n}>{t(`ui-desktop-reauth-step-${n}`)}</li>
      ))}
    </ol>
  );
}

export function AccessibilityButton() {
  const t = useT();
  return (
    <Button
      variant="primary"
      className="mt-2"
      onClick={() => {
        ipc.openAccessibilitySettings().catch(() => {});
      }}
    >
      {t('ui-desktop-open-accessibility')}
    </Button>
  );
}

function CapabilityRow({ area, cap }: { area: string; cap: Capability }) {
  const t = useT();
  const messageId = cap.state === 'active' ? null : reasonMessageId(cap.reason);
  return (
    <li className="px-3 py-2.5" data-area={area} data-state={cap.state}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">{t(`ui-desktop-area-${area}`)}</span>
        <span
          className={cx(
            'shrink-0 rounded-full border px-2 py-px text-xs font-semibold',
            BADGE[cap.state],
          )}
        >
          {t(`ui-desktop-state-${cap.state}`)}
        </span>
      </div>
      {messageId ? (
        <p className="mt-1 text-xs leading-relaxed text-fg-muted" data-reason={cap.reason}>
          {t(messageId)}
        </p>
      ) : null}
      {cap.state !== 'active' && cap.reason === 'no-accessibility-after-update' ? (
        <ReauthorizeSteps />
      ) : null}
      {cap.state !== 'active' && cap.reason && ACCESSIBILITY_REASONS.includes(cap.reason) ? (
        <AccessibilityButton />
      ) : null}
    </li>
  );
}

/** Asks macOS for permission; opens the notification settings if there is nothing to ask. */
export function AllowNotificationsButton() {
  const t = useT();
  return (
    <Button
      variant="primary"
      className="mt-2"
      onClick={() => {
        ipc
          .requestNotificationPermission()
          .then((asked) => (asked ? undefined : ipc.openNotificationSettings()))
          .catch(() => {});
      }}
    >
      {t('ui-desktop-allow-notifications')}
    </Button>
  );
}

export function OpenNotificationSettingsButton() {
  const t = useT();
  return (
    <Button
      variant="primary"
      className="mt-2"
      onClick={() => {
        ipc.openNotificationSettings().catch(() => {});
      }}
    >
      {t('ui-desktop-open-notifications')}
    </Button>
  );
}

/**
 * §4.8.5: the OS will not show our notifications, so a blocked command would go unnoticed. Says
 * so, with a way to fix it: macOS asks for permission first (`not-asked`); a switched-off setting
 * opens the system settings (an administrator's policy cannot be changed from there).
 */
export function NotificationNotice({ state }: { state: NotificationState | null }) {
  const t = useT();
  const { settings } = useSettings();
  const mac = settings.platform === 'macos';
  if (state === 'not-asked') {
    return (
      <div
        role="alert"
        data-notifications={state}
        className="mb-3 rounded-lg border border-warn-line bg-warn-bg px-3 py-2.5"
      >
        <p className="text-sm font-semibold text-warn">{t('ui-desktop-notify-not-asked-title')}</p>
        <p className="mt-1 text-xs leading-relaxed text-fg">{t('ui-desktop-notify-not-asked')}</p>
        <AllowNotificationsButton />
      </div>
    );
  }
  if (state !== 'disabled-app' && state !== 'disabled-user' && state !== 'disabled-policy') {
    return null;
  }
  const suffix = mac ? '-macos' : '';
  return (
    <div
      role="alert"
      data-notifications={state}
      className="mb-3 rounded-lg border border-warn-line bg-warn-bg px-3 py-2.5"
    >
      <p className="text-sm font-semibold text-warn">{t(`ui-desktop-notify-off-title${suffix}`)}</p>
      <p className="mt-1 text-xs leading-relaxed text-fg">
        {t(mac ? 'ui-desktop-notify-disabled-app-macos' : `ui-desktop-notify-${state}`)}
      </p>
      {state === 'disabled-policy' ? null : <OpenNotificationSettingsButton />}
    </div>
  );
}

/**
 * §4.8.5: Do Not Disturb, Focus and banner settings cannot be queried, so the user checks for
 * themselves: send one, and say what to look at if it does not appear (Windows and macOS).
 */
export function TestNotification() {
  const t = useT();
  const { settings } = useSettings();
  const [sent, setSent] = useState(false);
  if (settings.platform !== 'windows' && settings.platform !== 'macos') return null;
  return (
    <div className="mt-3" data-test-notification="">
      <Button
        onClick={() => {
          ipc
            .sendTestNotification()
            .then(() => setSent(true))
            .catch(() => {});
        }}
      >
        {t('ui-desktop-test-notification')}
      </Button>
      {sent ? (
        <p role="status" className="mt-2 text-xs leading-relaxed text-fg-muted">
          {t(`ui-desktop-test-notification-sent-${settings.platform}`)}
        </p>
      ) : null}
    </div>
  );
}

export function StatusCard({ status }: { status: ProtectionStatus | null }) {
  const t = useT();
  const notifications = useNotificationState();
  if (!status) {
    return (
      <p className="text-sm text-fg-muted" aria-live="polite">
        {t('ui-desktop-status-loading')}
      </p>
    );
  }
  return (
    <div aria-live="polite">
      <NotificationNotice state={notifications} />
      <p
        className={cx(
          'text-sm font-semibold',
          status.tray === 'normal'
            ? 'text-allow'
            : status.tray === 'degraded'
              ? 'text-warn'
              : 'text-quarantine',
        )}
      >
        {t(`ui-desktop-status-title-${status.tray}`)}
      </p>
      <ul className="mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface-2/50">
        {AREAS.map((area) => (
          <CapabilityRow key={area} area={area} cap={status[area]} />
        ))}
      </ul>
      {needsRestart(status) ? <RestartButton /> : null}
      <TestNotification />
    </div>
  );
}
