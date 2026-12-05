import { describe, expect, it } from 'vitest';
import { ABOUT_URL, openAbout } from '../src/about';

describe('"About PasteWarden" menu command', () => {
  it('uses GM_openInTab when the manager grants it', () => {
    const tabs: string[] = [];
    const opened: string[] = [];
    openAbout({
      openInTab: (url) => tabs.push(url),
      open: (url) => opened.push(url),
    });
    expect(tabs).toEqual([ABOUT_URL]);
    expect(opened).toEqual([]);
  });

  it('falls back to window.open without opener or referrer', () => {
    const calls: [string, string, string][] = [];
    openAbout({ open: (...a) => calls.push(a) });
    expect(calls).toEqual([[ABOUT_URL, '_blank', 'noopener,noreferrer']]);
  });

  it('falls back when GM_openInTab throws, and never throws itself', () => {
    const calls: string[] = [];
    openAbout({
      openInTab: () => {
        throw new Error('denied');
      },
      open: (url) => calls.push(url),
    });
    expect(calls).toEqual([ABOUT_URL]);
    expect(() =>
      openAbout({
        open: () => {
          throw new Error('blocked');
        },
      }),
    ).not.toThrow();
  });

  it('points at the docs site', () => {
    expect(ABOUT_URL).toBe('https://aionyx02.github.io/paste-warden/');
  });
});
