import {
  LocaleProvider,
  LocaleSwitcher,
  ShieldMark,
  ThemeProvider,
  ThemeSwitcher,
  useT,
} from '@paste-warden/ui';
import { type ReactNode, useEffect } from 'react';
import { Admin } from './pages/Admin';
import { Board } from './pages/Board';
import { Play } from './pages/Play';

export type Route = 'play' | 'board' | 'admin';

/** Path routing: the Worker serves index.html for every unknown path (SPA fallback). */
export function routeOf(pathname: string): Route {
  if (pathname === '/board' || pathname.startsWith('/board/')) return 'board';
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return 'admin';
  return 'play';
}

function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const t = useT();
  useEffect(() => {
    document.title = t('ui-arena-title');
  }, [t]);
  const wide = route !== 'play';
  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-surface">
        <div
          className={`mx-auto flex flex-wrap items-end justify-between gap-4 px-4 py-3 ${wide ? 'max-w-6xl' : 'max-w-2xl'}`}
        >
          <div className="flex items-center gap-3">
            <ShieldMark className="size-9 shrink-0" />
            <div>
              <h1 className="text-lg font-semibold leading-tight">{t('ui-arena-title')}</h1>
              <p className="text-sm text-fg-muted">{t('ui-arena-tagline')}</p>
            </div>
          </div>
          <section aria-label={t('ui-arena-prefs-label')} className="flex flex-wrap gap-3">
            <ThemeSwitcher />
            <LocaleSwitcher />
          </section>
        </div>
      </header>
      <main className={`mx-auto px-4 py-6 ${wide ? 'max-w-6xl' : 'max-w-2xl'}`}>{children}</main>
    </div>
  );
}

export function App({ pathname = window.location.pathname }: { pathname?: string }) {
  const route = routeOf(pathname);
  return (
    <ThemeProvider>
      <LocaleProvider>
        <Shell route={route}>
          {route === 'board' ? <Board /> : route === 'admin' ? <Admin /> : <Play />}
        </Shell>
      </LocaleProvider>
    </ThemeProvider>
  );
}
