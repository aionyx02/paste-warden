import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Diagnostics } from '../src/settings/Diagnostics';
import { renderDesktop } from './helpers';
import { calls, handlers } from './tauri';

const TEXT = 'PasteWarden diagnostics (format 1)\nproduct: desktop\n\n[events]\nnone\n';

describe('diagnostics export (docs/spec/diagnostics.md)', () => {
  it('shows the text first, then saves exactly that text', async () => {
    handlers.set('export_diagnostics', () => TEXT);
    handlers.set('save_diagnostics', () => '/Users/x/Downloads/pw.txt');
    renderDesktop(<Diagnostics />);
    expect(screen.queryByRole('textbox')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Show diagnostics' }));
    expect(await screen.findByRole('textbox', { name: 'Diagnostics' })).toHaveValue(TEXT);
    await userEvent.click(screen.getByRole('button', { name: 'Save to Downloads' }));
    expect(calls('save_diagnostics')).toEqual([{ text: TEXT }]);
    expect(await screen.findByRole('status')).toHaveTextContent('/Users/x/Downloads/pw.txt');
  });

  it('clears and reloads; opens the issue form without sending anything', async () => {
    let n = 0;
    handlers.set('export_diagnostics', () => `${TEXT}#${n++}`);
    renderDesktop(<Diagnostics />);
    await userEvent.click(screen.getByRole('button', { name: 'Show diagnostics' }));
    await screen.findByRole('textbox');
    await userEvent.click(screen.getByRole('button', { name: 'Clear history' }));
    expect(calls('clear_diagnostics')).toHaveLength(1);
    expect(screen.getByRole('textbox')).toHaveValue(`${TEXT}#1`);
    await userEvent.click(screen.getByRole('button', { name: 'Report a bug on GitHub' }));
    expect(calls('open_issue_page')).toEqual([undefined]);
  });

  it('shows a command error', async () => {
    handlers.set('open_issue_page', () => {
      throw { messageId: 'ui-desktop-diag-open-failed' };
    });
    renderDesktop(<Diagnostics />);
    await act(async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Report a bug on GitHub' }));
    });
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't open the browser");
  });
});
