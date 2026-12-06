// Jumping around the settings page: the sidebar, and the tray items that open it at a section
// ("Register secret…", "Manage secrets…", "Allowlist…", "Settings…").
import { useT } from '@paste-warden/ui';
import { useEffect, useState } from 'react';
import { events, ipc, subscribe, TRAY_SECTIONS, type TraySection } from '../lib/ipc';
import { cx } from '../ui/controls';

/** Section ids on the settings page, top to bottom (the sidebar's order). */
export const PAGE_SECTIONS = [
  'status',
  'paste-guard',
  'allowlist',
  'secrets',
  'scope',
  'limits',
  'startup',
  'appearance',
  'diagnostics',
  'about',
] as const;
export type PageSection = (typeof PAGE_SECTIONS)[number];

/** Where each tray item lands; `focus` is a field to put the cursor in. */
const TRAY_TARGET: Record<TraySection, { id: string; focus?: string }> = {
  general: { id: 'status' },
  'register-secret': { id: 'register-secret', focus: 'input' },
  secrets: { id: 'secrets-list' },
  allowlist: { id: 'allowlist', focus: 'input' },
};

function reducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

const FLASH = ['ring-2', 'ring-accent', 'ring-offset-4', 'ring-offset-surface'];

/**
 * Scrolls `id` to the top, moves focus there (a field when given, else the section itself, so
 * screen readers and the keyboard follow) and outlines it briefly so the eye finds it.
 */
export function goTo(id: string, focus?: string): boolean {
  const el = document.getElementById(id);
  if (!el) return false;
  el.scrollIntoView?.({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
  const field = focus ? el.querySelector<HTMLElement>(focus) : null;
  (field ?? el).focus?.({ preventScroll: true });
  el.classList.add(...FLASH);
  window.setTimeout(() => el.classList.remove(...FLASH), 1500);
  return true;
}

function isTraySection(value: unknown): value is TraySection {
  return typeof value === 'string' && (TRAY_SECTIONS as readonly string[]).includes(value);
}

function goToTray(section: unknown) {
  if (!isTraySection(section)) return;
  const target = TRAY_TARGET[section];
  // After the page has laid out (the window may have just been created).
  window.requestAnimationFrame(() => {
    goTo(target.id, target.focus);
  });
}

/** Follows the tray: the section asked for before this page loaded, then every `navigate`. */
export function useTrayNavigation() {
  useEffect(() => {
    let live = true;
    const stop = subscribe(() =>
      events.navigate((p) => {
        if (!live) return;
        goToTray(p?.section);
        // Already handled: don't jump there again on the next load.
        ipc.takeNavigation().catch(() => {});
      }),
    );
    ipc
      .takeNavigation()
      .then((section) => {
        if (live) goToTray(section);
      })
      .catch(() => {});
    return () => {
      live = false;
      stop();
    };
  }, []);
}

/** How far below the top of the window a section's top may be and still count as current. */
const SPY_OFFSET_PX = 120;

/**
 * The section being read, for the sidebar's highlight: the last one whose top has scrolled past
 * near the top of the window, or the last section when the page is scrolled to the bottom (a short
 * section there can never reach the top). Updated on scroll only.
 */
function useVisibleSection(): PageSection {
  const [current, setCurrent] = useState<PageSection>('status');
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const doc = document.documentElement;
      if (window.innerHeight + window.scrollY >= doc.scrollHeight - 2) {
        setCurrent(PAGE_SECTIONS[PAGE_SECTIONS.length - 1] as PageSection);
        return;
      }
      let found: PageSection = 'status';
      for (const id of PAGE_SECTIONS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= SPY_OFFSET_PX) found = id;
      }
      setCurrent(found);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);
  return current;
}

/** The sidebar: one link per section; hidden when the window is too narrow for two columns. */
export function SideNav({ labels }: { labels: Record<PageSection, string> }) {
  const t = useT();
  const visible = useVisibleSection();
  const [clicked, setClicked] = useState<PageSection | null>(null);
  const current = clicked ?? visible;
  useEffect(() => {
    // A click wins until the scroll it started has settled.
    if (clicked === null) return;
    const timer = window.setTimeout(() => setClicked(null), 800);
    return () => window.clearTimeout(timer);
  }, [clicked]);
  return (
    <nav
      aria-label={t('ui-desktop-nav-label')}
      className="sticky top-8 hidden w-44 shrink-0 self-start sm:block"
    >
      <ul className="grid gap-0.5 text-sm">
        {PAGE_SECTIONS.map((id) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={current === id ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                setClicked(id);
                goTo(id);
              }}
              className={cx(
                'block rounded-lg px-3 py-1.5 transition-colors',
                current === id
                  ? 'bg-surface-2 font-semibold text-fg'
                  : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
              )}
            >
              {labels[id]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
