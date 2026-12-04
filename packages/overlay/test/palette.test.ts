import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DARK, LIGHT, type Palette } from '../src/palette';
import { CSS } from '../src/styles';

const uiCss = readFileSync(resolve(import.meta.dirname, '../../ui/src/styles.css'), 'utf8');

/** `--pw-*` declarations inside the first rule whose selector starts with `selector`. */
function uiTokens(selector: string): Record<string, string> {
  const start = uiCss.indexOf(selector);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  const body = uiCss.slice(uiCss.indexOf('{', start) + 1, uiCss.indexOf('}', start));
  return Object.fromEntries(
    [...body.matchAll(/--pw-([a-z0-9-]+):\s*(#[0-9a-f]{3,8})\s*;/gi)].map((m) => [
      m[1],
      m[2]?.toLowerCase(),
    ]),
  );
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** [foreground, background, minimum]: text 4.5:1 (WCAG AA), focus ring / accent bar 3:1. */
const PAIRS: Array<[string, string, number]> = [
  ['fg', 'surface', 4.5],
  ['fg', 'surface-2', 4.5],
  ['fg-muted', 'surface', 4.5],
  ['fg-muted', 'surface-2', 4.5],
  ['accent-fg', 'accent', 4.5],
  ['quarantine', 'quarantine-bg', 4.5],
  ['quarantine', 'surface', 4.5],
  ['warn', 'warn-bg', 4.5],
  ['warn', 'surface', 4.5],
  ['code-fg', 'code', 4.5],
  ['focus', 'surface', 3],
  ['focus', 'surface-2', 3],
];

describe.each([
  ['light', LIGHT, ':root,\n[data-theme="light"]'],
  ['dark', DARK, '\n[data-theme="dark"] {'],
] as Array<[string, Palette, string]>)('%s palette', (_name, palette, selector) => {
  it('matches the desktop tokens in packages/ui/src/styles.css', () => {
    const ui = uiTokens(selector);
    for (const [key, value] of Object.entries(palette)) {
      if (key === 'code' || key === 'code-fg') continue; // from the ink / brand ramps
      expect(value, key).toBe(ui[key]);
    }
  });

  it.each(PAIRS)('%s on %s meets %d:1', (fg, bg, min) => {
    expect(contrast(palette[fg] as string, palette[bg] as string)).toBeGreaterThanOrEqual(min);
  });
});

describe('overlay CSS', () => {
  it('declares both palettes, the dark one only under prefers-color-scheme', () => {
    const dark = CSS.indexOf('@media (prefers-color-scheme:dark)');
    expect(dark).toBeGreaterThan(0);
    expect(CSS.slice(0, dark)).toContain(`--pw-surface:${LIGHT.surface};`);
    expect(CSS.slice(dark)).toContain(`--pw-surface:${DARK.surface};`);
    expect(CSS.slice(dark)).toContain(`--pw-quarantine:${DARK.quarantine};`);
    expect(CSS).toContain('color-scheme:light');
    expect(CSS).toContain('color-scheme:dark');
  });

  it('uses no colour outside the palette except the backdrop / shadow', () => {
    const allowed = new Set([...Object.values(LIGHT), ...Object.values(DARK)]);
    const hexes = CSS.match(/#[0-9a-f]{3,8}\b/gi) ?? [];
    expect(hexes.filter((h) => !allowed.has(h.toLowerCase()))).toEqual([]);
  });
});
