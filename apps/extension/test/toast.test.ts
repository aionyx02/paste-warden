// The warning notice uses the desktop palette (packages/overlay/src/palette.ts) in both OS
// colour schemes, and still behaves: text only, a dismiss button, gone after the timeout.
import { DARK, LIGHT } from '@paste-warden/overlay/palette';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NOTICE_CSS, showNotice } from '../src/lib/toast';

const content = {
  brand: 'PasteWarden',
  title: 'Check this text',
  body: 'It was pasted, but have a look.',
  reasons: ['<b>hidden characters</b>'],
  dismiss: 'OK',
};

describe('notice styles', () => {
  it('declares the light palette and the dark one under prefers-color-scheme', () => {
    const dark = NOTICE_CSS.indexOf('@media (prefers-color-scheme:dark)');
    expect(dark).toBeGreaterThan(0);
    expect(NOTICE_CSS.slice(0, dark)).toContain(`--pw-surface:${LIGHT.surface};`);
    expect(NOTICE_CSS.slice(0, dark)).toContain(`--pw-warn:${LIGHT.warn};`);
    expect(NOTICE_CSS.slice(dark)).toContain(`--pw-surface:${DARK.surface};`);
    expect(NOTICE_CSS.slice(dark)).toContain(`--pw-warn:${DARK.warn};`);
  });

  it('uses no colour outside the palette (amber is an accent, not the background)', () => {
    const allowed = new Set([...Object.values(LIGHT), ...Object.values(DARK)]);
    const hexes = NOTICE_CSS.match(/#[0-9a-f]{3,8}\b/gi) ?? [];
    expect(hexes.filter((h) => !allowed.has(h.toLowerCase()))).toEqual([]);
    expect(NOTICE_CSS).toMatch(/\.t\{[^}]*background:var\(--pw-surface\)/);
  });
});

describe('showNotice', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('shows text without parsing it and removes itself after the timeout', () => {
    vi.useFakeTimers();
    const attach = vi.spyOn(Element.prototype, 'attachShadow');
    showNotice(document, content, 1000);
    const host = document.querySelector('paste-warden-notice');
    expect(host).not.toBeNull();
    const root = attach.mock.results[0]?.value as ShadowRoot;
    expect(root.querySelector('li')?.textContent).toBe('<b>hidden characters</b>');
    expect(root.querySelector('b')).toBeNull();
    vi.advanceTimersByTime(1000);
    expect(document.querySelector('paste-warden-notice')).toBeNull();
    attach.mockRestore();
  });
});
