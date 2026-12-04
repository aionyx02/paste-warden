import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/settings/App';
import { PAGE_SECTIONS } from '../src/settings/Nav';
import { renderDesktop } from './helpers';
import { calls, emit, handlers } from './tauri';

let scrolled: string[];

beforeEach(() => {
  scrolled = [];
  handlers.set('list_secrets', () => []);
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
    scrolled.push(this.id);
  });
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    fn(0);
    return 0;
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Lets the mount effects' promises settle. */
const settle = () => act(async () => {});

describe('settings sidebar', () => {
  it('lists every section, in page order, each pointing at a section that exists', async () => {
    const { container } = renderDesktop(<App />, { platform: 'windows' });
    await settle();
    const nav = screen.getByRole('navigation', { name: 'Settings sections' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(PAGE_SECTIONS.map((id) => `#${id}`));
    for (const id of PAGE_SECTIONS) {
      expect(container.querySelector(`section#${id}`), id).not.toBeNull();
    }
  });

  it('a click scrolls to the section, focuses it and marks it current', async () => {
    renderDesktop(<App />, { platform: 'windows' });
    await settle();
    const nav = screen.getByRole('navigation', { name: 'Settings sections' });
    await userEvent.click(within(nav).getByRole('link', { name: 'Allowlist' }));
    expect(scrolled).toEqual(['allowlist']);
    expect(document.activeElement?.id).toBe('allowlist');
    expect(within(nav).getByRole('link', { name: 'Allowlist' })).toHaveAttribute(
      'aria-current',
      'location',
    );
  });
});

describe('tray navigation', () => {
  it('goes where the tray asked before the page loaded, with the cursor in the form', async () => {
    handlers.set('take_navigation', () => 'register-secret');
    renderDesktop(<App />, { platform: 'windows' });
    await settle();
    expect(scrolled).toEqual(['register-secret']);
    expect(document.activeElement).toBe(document.querySelector('#register-secret input'));
  });

  it('follows navigate events and clears the pending request', async () => {
    handlers.set('take_navigation', () => null);
    renderDesktop(<App />, { platform: 'windows' });
    await settle();
    expect(scrolled).toEqual([]);
    await emit('navigate', { section: 'secrets' });
    expect(scrolled).toEqual(['secrets-list']);
    expect(calls('take_navigation')).toHaveLength(2);
    // An unknown section does nothing.
    await emit('navigate', { section: 'nowhere' });
    expect(scrolled).toEqual(['secrets-list']);
  });
});
