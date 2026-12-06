import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { StartupSettings } from '../src/settings/Startup';
import { renderDesktop } from './helpers';
import { calls, handlers } from './tauri';

describe('start at login (phase-4.md §4.11)', () => {
  it('shows what the OS reports and changes it', async () => {
    let on = true;
    handlers.set('get_autostart', () => on);
    handlers.set('set_autostart', (args) => {
      on = Boolean(args?.enabled);
      return on;
    });
    renderDesktop(<StartupSettings platform="macos" />);
    const sw = await screen.findByRole('switch', { name: 'Start at login' });
    await waitFor(() => expect(sw).toBeChecked());
    await userEvent.click(sw);
    expect(calls('set_autostart')).toEqual([{ enabled: false }]);
    await waitFor(() => expect(sw).not.toBeChecked());
  });

  it('tells where the app lives once the window is closed', async () => {
    handlers.set('get_autostart', () => false);
    renderDesktop(<StartupSettings platform="macos" />);
    expect(
      await screen.findByText(/menu bar at the top of the screen, not in the Dock/),
    ).toBeInTheDocument();
  });

  it('reports a failure and shows the real state again', async () => {
    handlers.set('get_autostart', () => false);
    handlers.set('set_autostart', () => {
      throw { messageId: 'ui-desktop-error-autostart' };
    });
    renderDesktop(<StartupSettings platform="windows" />);
    const sw = await screen.findByRole('switch', { name: 'Start at login' });
    await waitFor(() => expect(sw).toBeEnabled());
    await userEvent.click(sw);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't change the start-at-login setting.",
    );
    await waitFor(() => expect(sw).not.toBeChecked());
  });
});
