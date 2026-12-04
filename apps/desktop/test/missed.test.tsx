import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { MissedNoticeBanner } from '../src/ui/MissedNotice';
import { renderDesktop } from './helpers';
import { calls, emit, handlers } from './tauri';

const NOTICE = {
  title: 'Blocked a suspicious "paste and run" command',
  body: 'The clipboard was cleared.\nRestore it from the tray if you trust it.',
  atMs: Date.UTC(2026, 11, 4, 3, 4, 5),
};

describe('missed notice (§4.8.5)', () => {
  it('shows nothing when no notification was missed', async () => {
    handlers.set('get_missed_notice', () => null);
    const { container } = renderDesktop(<MissedNoticeBanner />);
    await Promise.resolve();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('shows the notification Windows did not show, then clears it', async () => {
    handlers.set('get_missed_notice', () => NOTICE);
    renderDesktop(<MissedNoticeBanner />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(NOTICE.title);
    expect(alert).toHaveTextContent('The clipboard was cleared.');
    expect(alert).toHaveTextContent('Windows notifications are off');
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(calls('dismiss_missed_notice')).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('follows the event and ignores a malformed payload', async () => {
    handlers.set('get_missed_notice', () => null);
    renderDesktop(<MissedNoticeBanner />);
    await emit('missed-notice', { title: 1 });
    expect(screen.queryByRole('alert')).toBeNull();
    await emit('missed-notice', NOTICE);
    expect(await screen.findByRole('alert')).toHaveTextContent(NOTICE.title);
  });

  it('renders text, never HTML', async () => {
    handlers.set('get_missed_notice', () => ({ ...NOTICE, title: '<img src=x onerror=1>' }));
    const { container } = renderDesktop(<MissedNoticeBanner />);
    await screen.findByRole('alert');
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('<img src=x onerror=1>')).toBeInTheDocument();
  });
});
