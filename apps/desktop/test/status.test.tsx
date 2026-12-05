import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { parseFtl } from '../src/lib/core-messages';
import { NOTIFICATION_STATES, REASONS } from '../src/lib/ipc';
import { scopeRows } from '../src/ui/ScopeTable';
import { NotificationNotice, StatusCard, TestNotification } from '../src/ui/StatusCard';
import { renderDesktop, status } from './helpers';
import { calls, emit, handlers } from './tauri';

const ftl = (locale: string) =>
  parseFtl(readFileSync(resolve(__dirname, `../../../locales/${locale}/ui-desktop.ftl`), 'utf8'));
const en = ftl('en');
const zh = ftl('zh-TW');

describe('ui-desktop.ftl', () => {
  it('zh-TW and en define the same ids', () => {
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
  });

  it('has one status message per Reason', () => {
    for (const r of REASONS) {
      expect(en[`ui-desktop-status-${r}`], r).toBeTruthy();
      expect(zh[`ui-desktop-status-${r}`], r).toBeTruthy();
    }
  });
});

describe('status card', () => {
  it('says everything works when it does', () => {
    renderDesktop(<StatusCard status={status()} />);
    expect(screen.getByText('All protection is working.')).toBeInTheDocument();
    expect(screen.getAllByText('Working')).toHaveLength(4);
  });

  it.each(REASONS)('renders the message for %s', (reason) => {
    for (const locale of ['en', 'zh-TW'] as const) {
      const { container, unmount } = renderDesktop(
        <StatusCard
          status={status({ intercept: { state: 'degraded', reason }, tray: 'degraded' })}
        />,
        { locale },
      );
      const row = container.querySelector('[data-area="intercept"]') as HTMLElement;
      const message = row.querySelector(`[data-reason="${reason}"]`);
      const expected = (locale === 'en' ? en : zh)[`ui-desktop-status-${reason}`];
      // Plain messages render verbatim; none of them should fall back to the id.
      expect(message?.textContent).toBe(expected);
      expect(container.textContent).not.toContain(`ui-desktop-status-${reason}`);
      unmount();
    }
  });

  it('shows an unavailable capability and a generic line for an unknown reason', () => {
    const { container } = renderDesktop(
      <StatusCard
        status={status({ watch: { state: 'unavailable', reason: 'brand-new' }, tray: 'failed' })}
      />,
    );
    const row = container.querySelector('[data-area="watch"]') as HTMLElement;
    expect(within(row).getByText('Unavailable')).toBeInTheDocument();
    expect(within(row).getByText('This protection is limited right now.')).toBeInTheDocument();
    expect(screen.getByText('Some protection is not working. Details below.')).toBeInTheDocument();
  });

  it.each([
    ['degraded', 'hook-lost'],
    ['unavailable', 'hook-lost'],
    ['unavailable', 'host-failed'],
  ] as const)('offers one restart button when intercept is %s (%s)', async (state, reason) => {
    const all = { state, reason };
    renderDesktop(
      <StatusCard
        status={
          reason === 'host-failed'
            ? status({ watch: all, write: all, foreground: all, intercept: all, tray: 'failed' })
            : status({ intercept: all, tray: state === 'degraded' ? 'degraded' : 'failed' })
        }
      />,
    );
    const buttons = screen.getAllByRole('button', { name: 'Restart PasteWarden' });
    expect(buttons).toHaveLength(1);
    await userEvent.click(buttons[0] as HTMLElement);
    expect(calls('restart')).toHaveLength(1);
  });

  it.each([
    ['all active', status()],
    [
      'elevated foreground',
      status({ intercept: { state: 'degraded', reason: 'elevated-foreground' }, tray: 'degraded' }),
    ],
    [
      'turned off in settings',
      status({ intercept: { state: 'unavailable', reason: 'disabled-in-settings' } }),
    ],
  ])('has no restart button when %s', (_name, s) => {
    renderDesktop(<StatusCard status={s} />);
    expect(screen.queryByRole('button', { name: 'Restart PasteWarden' })).toBeNull();
  });

  it('offers the Accessibility button and GUI steps after an update', async () => {
    renderDesktop(
      <StatusCard
        status={status({
          intercept: { state: 'unavailable', reason: 'no-accessibility-after-update' },
          tray: 'failed',
        })}
      />,
    );
    expect(screen.getByText(/click “−” below it to remove it/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open Accessibility settings' }));
    expect(calls('open_accessibility_settings')).toHaveLength(1);
  });
});

describe('protection scope', () => {
  it('never claims right-click, menu or drag-and-drop pastes are confirmed', () => {
    for (const platform of ['windows', 'macos', 'linux'] as const) {
      const rows = scopeRows(platform, status());
      for (const m of ['context-menu', 'edit-menu', 'drag-drop', 'remote-desktop']) {
        expect(rows.find((r) => r.method === m)?.confirm).toBe('not-covered');
      }
    }
  });

  it('follows the live intercept status for keyboard pastes', () => {
    const rows = scopeRows(
      'linux',
      status({ intercept: { state: 'unavailable', reason: 'wayland-no-intercept' } }),
    );
    expect(rows.find((r) => r.method === 'keyboard')?.confirm).toBe('unavailable');
  });
});

describe('notification notice (§4.8.5)', () => {
  const DISABLED = ['disabled-app', 'disabled-user', 'disabled-policy'] as const;

  it('stays hidden while notifications are shown or the state is unknown', () => {
    for (const state of ['enabled', 'unknown', null] as const) {
      const { container, unmount } = renderDesktop(<NotificationNotice state={state} />);
      expect(container.querySelector('[role="alert"]')).toBeNull();
      unmount();
    }
  });

  it('has a message for every disabled state in both locales', () => {
    for (const state of NOTIFICATION_STATES.filter((s) => s.startsWith('disabled-'))) {
      expect(en[`ui-desktop-notify-${state}`], state).toBeTruthy();
      expect(zh[`ui-desktop-notify-${state}`], state).toBeTruthy();
    }
  });

  it.each(DISABLED)(
    'explains %s, with a settings button unless policy forbids it',
    async (state) => {
      const { unmount } = renderDesktop(<NotificationNotice state={state} />);
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent(en['ui-desktop-notify-off-title'] as string);
      expect(alert).toHaveTextContent(en[`ui-desktop-notify-${state}`] as string);
      const button = within(alert).queryByRole('button', { name: 'Open notification settings' });
      if (state === 'disabled-policy') {
        expect(button).toBeNull();
      } else {
        await userEvent.click(button as HTMLElement);
        expect(calls('open_notification_settings')).toHaveLength(1);
      }
      unmount();
    },
  );

  it('macOS: asks for permission when not asked yet, falls back to the settings', async () => {
    handlers.set('request_notification_permission', () => true);
    const { unmount } = renderDesktop(<NotificationNotice state="not-asked" />, {
      platform: 'macos',
    });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(en['ui-desktop-notify-not-asked-title'] as string);
    await userEvent.click(within(alert).getByRole('button', { name: 'Allow notifications' }));
    expect(calls('request_notification_permission')).toHaveLength(1);
    expect(calls('open_notification_settings')).toHaveLength(0);
    unmount();
    // Nothing to ask (not an app bundle, already answered): open the settings instead.
    handlers.set('request_notification_permission', () => false);
    renderDesktop(<NotificationNotice state="not-asked" />, { platform: 'macos' });
    await userEvent.click(screen.getByRole('button', { name: 'Allow notifications' }));
    expect(calls('open_notification_settings')).toHaveLength(1);
  });

  it.each(['windows', 'macos'] as const)(
    '%s: sends a test notification and says what to check if it does not appear',
    async (platform) => {
      handlers.set('send_test_notification', () => true);
      renderDesktop(<TestNotification />, { platform });
      await userEvent.click(screen.getByRole('button', { name: 'Send a test notification' }));
      expect(calls('send_test_notification')).toHaveLength(1);
      expect(await screen.findByRole('status')).toHaveTextContent(
        platform === 'windows' ? 'Do Not Disturb' : 'Focus',
      );
    },
  );

  it('linux has no test notification button', () => {
    const { container } = renderDesktop(<TestNotification />, { platform: 'linux' });
    expect(container.querySelector('[data-test-notification]')).toBeNull();
  });

  it('macOS: notifications turned off use the macOS wording', () => {
    renderDesktop(<NotificationNotice state="disabled-app" />, { platform: 'macos' });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(en['ui-desktop-notify-off-title-macos'] as string);
    expect(alert).toHaveTextContent('System Settings → Notifications');
    expect(alert).not.toHaveTextContent('Windows');
  });

  it('the status card asks Rust and follows the event', async () => {
    handlers.set('get_notification_state', () => 'disabled-app');
    renderDesktop(<StatusCard status={status()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      en['ui-desktop-notify-off-title'] as string,
    );
    await emit('notification-state', 'enabled');
    expect(screen.queryByRole('alert')).toBeNull();
    // An id this version does not know is ignored, never shown raw.
    await emit('notification-state', 'brand-new');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
