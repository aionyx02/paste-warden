// theme-boot.js runs before React: the manual theme the pages mirrored wins over the OS, so a
// window doesn't flash the OS theme while the settings load (2026-12-04 audit).
import { readFileSync } from 'node:fs';
import { mirrorThemeMode } from '@paste-warden/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';

const here = (p: string) => new URL(p, import.meta.url);
const scripts = {
  desktop: readFileSync(here('../public/theme-boot.js'), 'utf8'),
  extension: readFileSync(here('../../extension/public/theme-boot.js'), 'utf8'),
};

function run(osDark: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: osDark && q.includes('dark') }));
  new Function(scripts.desktop)();
  const root = document.documentElement;
  return [root.dataset.theme, root.style.colorScheme];
}

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  vi.unstubAllGlobals();
});

describe('theme-boot.js', () => {
  it('the desktop and extension copies are the same script', () => {
    expect(scripts.extension).toBe(scripts.desktop);
  });

  it('a mirrored manual theme wins over the OS', () => {
    mirrorThemeMode('dark');
    expect(run(false)).toEqual(['dark', 'dark']);
    mirrorThemeMode('light');
    expect(run(true)).toEqual(['light', 'light']);
  });

  it('system (or nothing stored) follows the OS', () => {
    expect(run(true)).toEqual(['dark', 'dark']);
    mirrorThemeMode('system');
    expect(run(false)).toEqual(['light', 'light']);
  });

  it('blocked storage still follows the OS', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(run(true)).toEqual(['dark', 'dark']);
  });
});
