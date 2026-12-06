import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { UpdateStatus } from '../src/lib/ipc';
import { About } from '../src/settings/About';
import { renderDesktop } from './helpers';
import { calls, emit, handlers } from './tauri';

function update(patch: Partial<UpdateStatus> = {}): UpdateStatus {
  return {
    current: '0.1.4',
    enabled: true,
    checking: false,
    lastCheckedMs: null,
    failed: false,
    latest: null,
    hasDownload: false,
    ...patch,
  };
}

describe('About and the update check (docs/spec/update-check.md)', () => {
  it('opens fixed links by id, never by URL', async () => {
    handlers.set('get_update_status', () => update());
    renderDesktop(<About />);
    expect(await screen.findByText('PasteWarden 0.1.4')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'GitHub project' }));
    await userEvent.click(screen.getByRole('button', { name: 'Docs and live demo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Report a bug on GitHub' }));
    expect(calls('open_link')).toEqual([{ id: 'repo' }, { id: 'site' }, { id: 'issue' }]);
    // Nothing new: no download button.
    expect(screen.queryByRole('button', { name: /Download/ })).toBeNull();
  });

  it('shows a newer version with download and release notes', async () => {
    handlers.set('get_update_status', () => update());
    renderDesktop(<About />);
    await emit('update-state', update({ latest: '0.2.0', hasDownload: true, lastCheckedMs: 1 }));
    expect(screen.getByText('Version 0.2.0 is available (you have 0.1.4)')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Download 0.2.0' }));
    await userEvent.click(screen.getByRole('button', { name: "What's new" }));
    expect(calls('open_link')).toEqual([{ id: 'download' }, { id: 'release' }]);
  });

  it('turns the automatic check off and checks on demand', async () => {
    handlers.set('get_update_status', () => update());
    renderDesktop(<About />);
    const sw = screen.getByRole('switch', { name: 'Check for new versions automatically' });
    expect(sw).toBeChecked();
    await userEvent.click(sw);
    expect(calls('set_update_check')).toEqual([{ enabled: false }]);
    expect(sw).not.toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Check now' }));
    expect(calls('check_update_now')).toHaveLength(1);
    await emit('update-state', update({ lastCheckedMs: 1 }));
    expect(screen.getByText('You have the latest version.')).toBeInTheDocument();
    await emit('update-state', update({ lastCheckedMs: 2, failed: true }));
    expect(screen.getByText(/Couldn't reach GitHub/)).toBeInTheDocument();
  });
});
