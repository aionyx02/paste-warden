import { LocaleSwitcher, ShieldMark, ThemeSwitcher, useLocale } from '@paste-warden/ui';
import { type ReactNode, useId } from 'react';
import { docsUrl, RELEASES_URL, REPO_URL } from '../lib/links';
import { PLAY_HASH, type View } from '../lib/view';
import { badge, button, CARD, ICON_TILE } from '../park/recipes';
import type { EngineState } from '../useEngine';
import {
  ArrowIcon,
  BotIcon,
  BrowserIcon,
  CodeIcon,
  CpuIcon,
  DesktopIcon,
  EyeOffIcon,
  GitHubIcon,
  KeyIcon,
  LockIcon,
  NoSignalIcon,
  ScriptIcon,
  SwapIcon,
  TerminalIcon,
  WalletIcon,
} from './icons';

const LINK =
  'rounded-l1 px-2.5 py-1.5 text-sm font-medium text-fg-muted transition-colors hover:bg-gray-a3 hover:text-fg';

export function Header({ view }: { view: View }) {
  const { t, locale } = useLocale();
  return (
    <header className="sticky top-0 z-20 border-b border-border-muted bg-canvas/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <a href="#top" className="flex shrink-0 items-center gap-2 rounded-md">
          <ShieldMark className="size-7" />
          <span className="text-[0.9375rem] font-semibold tracking-tight">PasteWarden</span>
          <span className="sr-only">{t('ui-web-tagline')}</span>
        </a>
        <nav aria-label={t('ui-web-nav-label')} className="min-w-0">
          <ul className="flex items-center gap-0.5 overflow-x-auto">
            <li className="hidden sm:block">
              <a href="#features" className={LINK}>
                {t('ui-web-nav-features')}
              </a>
            </li>
            <li>
              <a href="#download" className={LINK}>
                {t('ui-web-nav-download')}
              </a>
            </li>
            <li className="hidden sm:block">
              <a
                href={PLAY_HASH}
                className={`${LINK} aria-[current=page]:text-fg`}
                aria-current={view === 'play' ? 'page' : undefined}
              >
                {t('ui-web-nav-playground')}
              </a>
            </li>
            <li>
              <a href={docsUrl(locale)} className={LINK}>
                {t('ui-web-nav-docs')}
              </a>
            </li>
            <li>
              <a
                href={REPO_URL}
                className={`${LINK} inline-flex items-center`}
                rel="noopener noreferrer"
              >
                <GitHubIcon className="size-5" />
                <span className="sr-only">{t('ui-web-nav-github')}</span>
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}

export function Hero() {
  const { t } = useLocale();
  return (
    <div className="relative -mx-4 px-4 pt-16 pb-10 sm:-mx-6 sm:px-6 sm:pt-24">
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 -z-10" />
      <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
        <p className={`${badge('outline')} py-1 text-sm`} data-testid="privacy-badge">
          <LockIcon className="size-3.5 shrink-0" />
          {t('ui-web-hero-badge')}
        </p>
        <h1 className="mt-6 text-4xl font-semibold tracking-tight text-balance sm:text-[3.5rem] sm:leading-[1.1]">
          {/* Two lines broken at the comma: CJK has no spaces for text-balance to use. */}
          <span className="block">{t('ui-web-hero-title-1')}</span>
          <span className="block">{t('ui-web-hero-title-2')}</span>
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-fg-muted text-pretty">
          {t('ui-web-hero-lead')}
        </p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <a href="#download" className={button({ size: 'lg' })} data-testid="cta-download">
            {t('ui-web-cta-download')}
            <ArrowIcon className="size-4" />
          </a>
          <a
            href={PLAY_HASH}
            className={button({ variant: 'outline', size: 'lg' })}
            data-testid="cta-play"
          >
            {t('ui-web-nav-playground')}
          </a>
        </div>
        <p className="mt-4 text-sm text-fg-muted">{t('ui-web-hero-platforms')}</p>
      </div>
    </div>
  );
}

function SectionHeading({ id, title, lead }: { id: string; title: string; lead?: string }) {
  return (
    <div className="max-w-2xl">
      <h2 id={id} className="text-3xl font-semibold tracking-tight text-balance">
        {title}
      </h2>
      {lead && <p className="mt-3 text-lg leading-relaxed text-fg-muted text-pretty">{lead}</p>}
    </div>
  );
}

function Point({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <li className={`${CARD} p-6`}>
      <span className={ICON_TILE}>{icon}</span>
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-fg-muted">{body}</p>
    </li>
  );
}

/** The demo with a heading of its own. */
export function DemoSection({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const id = useId();
  return (
    <section id="demo" aria-labelledby={id} className="scroll-mt-20">
      <SectionHeading id={id} title={t('ui-web-demo-title')} lead={t('ui-web-demo-lead')} />
      <div className="mt-8">{children}</div>
    </section>
  );
}

const FEATURES = [
  { key: 'clickfix', icon: <TerminalIcon className="size-5" /> },
  { key: 'pastejack', icon: <SwapIcon className="size-5" /> },
  { key: 'secrets', icon: <KeyIcon className="size-5" /> },
  { key: 'wallet', icon: <WalletIcon className="size-5" /> },
  { key: 'hidden', icon: <EyeOffIcon className="size-5" /> },
  { key: 'agent', icon: <BotIcon className="size-5" /> },
] as const;

export function Features() {
  const { t } = useLocale();
  const id = useId();
  return (
    <section id="features" aria-labelledby={id} className="scroll-mt-20">
      <SectionHeading id={id} title={t('ui-web-features-title')} lead={t('ui-web-features-lead')} />
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <Point
            key={f.key}
            icon={f.icon}
            title={t(`ui-web-feature-${f.key}-title`)}
            body={t(`ui-web-feature-${f.key}-body`)}
          />
        ))}
      </ul>
    </section>
  );
}

export function HowItWorks() {
  const { t } = useLocale();
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <SectionHeading id={id} title={t('ui-web-how-title')} />
      <ol className="mt-8 grid gap-4 md:grid-cols-3">
        {[1, 2, 3].map((n) => (
          <li key={n} className={`${CARD} p-6`}>
            <span className="inline-flex size-8 items-center justify-center rounded-full bg-solid text-sm font-semibold text-solid-fg">
              {n}
            </span>
            <h3 className="mt-4 font-semibold">{t(`ui-web-how-${n}-title`)}</h3>
            <p className="mt-1 text-sm leading-relaxed text-fg-muted">
              {t(`ui-web-how-${n}-body`)}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

interface Platform {
  key: 'desktop' | 'chrome' | 'userscript';
  icon: ReactNode;
  guide: string;
  /** Operating systems or browsers, each with its release status. */
  targets: { name: string; preview?: boolean }[];
}

const PLATFORMS: Platform[] = [
  {
    key: 'desktop',
    icon: <DesktopIcon className="size-5" />,
    guide: 'user/install/desktop/',
    targets: [
      { name: 'Windows 10 / 11' },
      { name: 'macOS', preview: true },
      { name: 'Linux', preview: true },
    ],
  },
  {
    key: 'chrome',
    icon: <BrowserIcon className="size-5" />,
    guide: 'user/install/chrome-edge/',
    targets: [{ name: 'Chrome' }, { name: 'Edge' }],
  },
  {
    key: 'userscript',
    icon: <ScriptIcon className="size-5" />,
    guide: 'user/install/userscript/',
    targets: [{ name: 'Firefox' }, { name: 'Safari' }, { name: 'Violentmonkey / Tampermonkey' }],
  },
];

export function Downloads() {
  const { t, locale } = useLocale();
  const id = useId();
  return (
    <section id="download" aria-labelledby={id} className="scroll-mt-20">
      <SectionHeading id={id} title={t('ui-web-download-title')} lead={t('ui-web-download-lead')} />
      <ul className="mt-8 grid gap-4 lg:grid-cols-3">
        {PLATFORMS.map((p) => (
          <li
            key={p.key}
            data-platform={p.key}
            className={`${CARD} flex flex-col p-6 transition-shadow hover:shadow-md`}
          >
            <span className={ICON_TILE}>{p.icon}</span>
            <h3 className="mt-4 font-semibold">{t(`ui-web-dl-${p.key}`)}</h3>
            <p className="mt-1 flex-1 text-sm leading-relaxed text-fg-muted">
              {t(`ui-web-dl-${p.key}-desc`)}
            </p>
            <ul className="mt-4 flex flex-wrap gap-1.5">
              {p.targets.map((target) => (
                <li key={target.name} className={badge('subtle')}>
                  {target.name}
                  {target.preview && ` · ${t('ui-web-dl-preview')}`}
                </li>
              ))}
            </ul>
            <a
              href={docsUrl(locale, p.guide)}
              className="mt-5 inline-flex items-center gap-1.5 self-start rounded-l1 text-sm font-semibold text-accent underline-offset-4 hover:underline"
            >
              {t('ui-web-dl-guide')}
              <span className="sr-only">: {t(`ui-web-dl-${p.key}`)}</span>
              <ArrowIcon className="size-4" />
            </a>
          </li>
        ))}
      </ul>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
        <a
          href={`${RELEASES_URL}/latest`}
          rel="noopener noreferrer"
          className={button({ size: 'lg' })}
        >
          <GitHubIcon className="size-5" />
          {t('ui-web-dl-releases')}
          <span className="sr-only">{t('ui-web-external')}</span>
        </a>
        <p className="max-w-xl text-sm leading-relaxed text-fg-muted">
          {t('ui-web-dl-never-paste')}
        </p>
      </div>
    </section>
  );
}

export function Privacy() {
  const { t } = useLocale();
  const id = useId();
  return (
    <section id="privacy" aria-labelledby={id} className="scroll-mt-20">
      <SectionHeading id={id} title={t('ui-web-privacy-title')} lead={t('ui-web-privacy-lead')} />
      <ul className="mt-8 grid gap-4 md:grid-cols-3">
        <Point
          icon={<CpuIcon className="size-5" />}
          title={t('ui-web-privacy-local-title')}
          body={t('ui-web-privacy-local-body')}
        />
        <Point
          icon={<NoSignalIcon className="size-5" />}
          title={t('ui-web-privacy-none-title')}
          body={t('ui-web-privacy-none-body')}
        />
        <Point
          icon={<CodeIcon className="size-5" />}
          title={t('ui-web-privacy-open-title')}
          body={t('ui-web-privacy-open-body')}
        />
      </ul>
    </section>
  );
}

/** Invitation to the playground, between the product sections and the FAQ. */
export function TryIt() {
  const { t } = useLocale();
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={`${CARD} flex flex-col items-start gap-5 p-8 sm:flex-row sm:items-center sm:justify-between`}
    >
      <div className="max-w-2xl">
        <h2 id={id} className="text-2xl font-semibold tracking-tight">
          {t('ui-web-try-title')}
        </h2>
        <p className="mt-2 leading-relaxed text-fg-muted text-pretty">{t('ui-web-try-body')}</p>
      </div>
      <a href={PLAY_HASH} className={button({ size: 'lg' })}>
        {t('ui-web-nav-playground')}
        <ArrowIcon className="size-4" />
      </a>
    </section>
  );
}

const FAQ = ['security', 'upload', 'mistake', 'smartscreen', 'limits'] as const;

export function Faq() {
  const { t, locale } = useLocale();
  const id = useId();
  return (
    <section id="faq" aria-labelledby={id} className="scroll-mt-20">
      <SectionHeading id={id} title={t('ui-web-faq-title')} />
      <div className="mt-8 divide-y divide-border-muted rounded-l3 border border-border-default">
        {FAQ.map((q) => (
          <details key={q} className="group px-6 py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-l1 font-semibold">
              {t(`ui-web-faq-${q}-q`)}
              <ArrowIcon className="size-4 shrink-0 rotate-90 text-fg-muted transition-transform group-open:-rotate-90 motion-reduce:transition-none" />
            </summary>
            <p className="mt-3 leading-relaxed text-fg-muted">
              {t(`ui-web-faq-${q}-a`)}
              {q === 'limits' && (
                <>
                  {' '}
                  <a
                    href={docsUrl(locale, 'user/limits/')}
                    className="font-semibold text-accent underline-offset-4 hover:underline"
                  >
                    {t('ui-web-faq-limits-link')}
                  </a>
                </>
              )}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}

/** Engine version line under the playground. Fixed height: it fills in without moving anything. */
export function EngineInfo({ engine }: { engine: EngineState }) {
  const { t } = useLocale();
  const ready = engine.status === 'ready' ? engine.engine.core : undefined;
  return (
    <p className="mt-6 min-h-5 font-mono text-xs text-fg-muted" data-testid="engine-info">
      {ready
        ? t('ui-web-footer-engine', {
            version: ready.engineVersion(),
            backend: t(`ui-web-backend-${ready.backend() ?? 'wasm'}`),
          })
        : ''}
    </p>
  );
}

export function Footer() {
  const { t, locale } = useLocale();
  return (
    <footer className="mt-24 border-t border-border-muted bg-bg-subtle">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 text-sm text-fg-muted sm:px-6 md:flex-row md:items-end md:justify-between">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>© PasteWarden · {t('ui-web-footer-license')}</span>
          <a
            href={REPO_URL}
            rel="noopener noreferrer"
            className="underline-offset-2 hover:underline"
          >
            GitHub
          </a>
          <a href={docsUrl(locale)} className="underline-offset-2 hover:underline">
            {t('ui-web-nav-docs')}
          </a>
        </p>
        <section aria-label={t('ui-web-prefs-label')} className="flex flex-wrap gap-x-5 gap-y-3">
          <ThemeSwitcher />
          <LocaleSwitcher />
        </section>
      </div>
    </footer>
  );
}
