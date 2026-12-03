import {
  LocaleProvider,
  localPreferenceStore,
  type PreferenceStore,
  ThemeProvider,
  useLocale,
} from '@paste-warden/ui';
import { lazy, Suspense, useEffect, useMemo } from 'react';
import { Demo } from './components/Demo';
import {
  DemoSection,
  Downloads,
  Faq,
  Features,
  Footer,
  Header,
  Hero,
  HowItWorks,
  Privacy,
  TryIt,
} from './components/Sections';
import { urlLocaleStore } from './lib/lang';
import { useView } from './lib/view';

function Home() {
  return (
    <>
      <Hero />
      <div className="grid gap-28">
        <DemoSection>
          <Demo />
        </DemoSection>
        <Features />
        <HowItWorks />
        <Downloads />
        <Privacy />
        <TryIt />
        <Faq />
      </div>
    </>
  );
}

/**
 * The playground view, in its own chunk: the home page does not download the playground or the
 * engine loader (the WASM itself only loads once the view mounts).
 */
const PlayView = lazy(() => import('./PlayView'));

function Page() {
  const { t } = useLocale();
  const view = useView();

  useEffect(() => {
    document.title = view === 'play' ? t('ui-web-title-play') : t('ui-web-title');
  }, [t, view]);

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-l2 focus:bg-surface focus:px-4 focus:py-2 focus:shadow-md"
      >
        {t('ui-web-skip')}
      </a>
      <Header view={view} />
      <main id="main" className="mx-auto max-w-6xl px-4 sm:px-6" data-view={view}>
        <span id="top" />
        {view === 'play' ? (
          // A screen-tall placeholder while the chunk loads: the footer stays below the fold
          // instead of jumping down when the playground arrives (no layout shift).
          <Suspense fallback={<div className="min-h-screen" />}>
            <PlayView />
          </Suspense>
        ) : (
          <Home />
        )}
      </main>
      <Footer />
    </>
  );
}

export function App({ storage = localPreferenceStore }: { storage?: PreferenceStore }) {
  const localeStore = useMemo(() => urlLocaleStore(storage), [storage]);
  return (
    <ThemeProvider storage={storage}>
      <LocaleProvider storage={localeStore}>
        <Page />
      </LocaleProvider>
    </ThemeProvider>
  );
}
