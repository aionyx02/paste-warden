/**
 * The product palette for in-page UI (the overlay dialogs here, the extension / userscript
 * notice in apps/extension/src/lib/toast.ts), so it looks like the desktop app.
 *
 * Source of truth: the `--pw-*` tokens in packages/ui/src/styles.css. A closed shadow root can't
 * see those variables (and must not take the page's), so the same values are copied here;
 * test/palette.test.ts fails when the two drift apart. Black, white and greys; colour only where
 * it means something (red = quarantine, amber = warn), as accents on a neutral surface.
 */
export type Palette = Record<string, string>;

/** `[data-theme="light"]` in packages/ui/src/styles.css. */
export const LIGHT: Palette = {
  surface: '#ffffff',
  'surface-2': '#fafaf9',
  line: '#dcdcda',
  fg: '#161616',
  'fg-muted': '#61615f',
  accent: '#161616',
  'accent-fg': '#ffffff',
  focus: '#161616',
  quarantine: '#b3261e',
  'quarantine-bg': '#f9edec',
  'quarantine-line': '#ebc4c0',
  warn: '#7d5a12',
  'warn-bg': '#f6f0e2',
  'warn-line': '#e3d2a8',
  // Masked previews: the desktop confirm window's `bg-ink-900 text-brand-200`.
  code: '#161616',
  'code-fg': '#d4d4d1',
};

/** `[data-theme="dark"]` in packages/ui/src/styles.css. */
export const DARK: Palette = {
  surface: '#1f1f1f',
  'surface-2': '#262626',
  line: '#343434',
  fg: '#ededed',
  'fg-muted': '#a3a3a3',
  accent: '#ededed',
  'accent-fg': '#161616',
  focus: '#ededed',
  quarantine: '#e38a82',
  'quarantine-bg': '#33201e',
  'quarantine-line': '#55302c',
  warn: '#d4b06a',
  'warn-bg': '#302a1d',
  'warn-line': '#584a2c',
  // `dark:bg-ink-950 text-brand-200`.
  code: '#0e0e0e',
  'code-fg': '#d4d4d1',
};

/** `--pw-surface:#ffffff;--pw-line:…` for a style rule. */
export function cssVars(p: Palette): string {
  return Object.entries(p)
    .map(([k, v]) => `--pw-${k}:${v};`)
    .join('');
}
