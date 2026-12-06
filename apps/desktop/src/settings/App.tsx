import { LocaleSwitcher, ShieldMark, ThemeSwitcher, useT } from '@paste-warden/ui';
import { getVersion } from '@tauri-apps/api/app';
import { useEffect, useState } from 'react';
import { ipc } from '../lib/ipc';
import { Button, Section } from '../ui/controls';
import { useSettings } from '../ui/DesktopRoot';
import { MissedNoticeBanner } from '../ui/MissedNotice';
import { PlatformLimits, ScopeTable } from '../ui/ScopeTable';
import { StatusCard } from '../ui/StatusCard';
import { useProtectionStatus } from '../ui/useProtectionStatus';
import { Diagnostics } from './Diagnostics';
import { type PageSection, SideNav, useTrayNavigation } from './Nav';
import { Allowlist, PasteGuardSwitches } from './PasteGuard';
import { SecretsManager } from './Secrets';
import { StartupSettings } from './Startup';

function About() {
  const t = useT();
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    getVersion()
      .then(setVersion)
      .catch(() => {});
  }, []);
  return (
    <div className="grid gap-3 text-sm">
      <p>
        {t('ui-desktop-about-version', { version: version ?? '—' })}
        <br />
        <span className="text-fg-muted">{t('ui-desktop-about-privacy')}</span>
      </p>
      <div>
        <Button
          variant="danger"
          onClick={() => {
            ipc.quit().catch(() => {});
          }}
        >
          {t('ui-desktop-quit')}
        </Button>
      </div>
    </div>
  );
}

export function App() {
  const t = useT();
  const { settings } = useSettings();
  const status = useProtectionStatus();
  useTrayNavigation();

  useEffect(() => {
    document.title = t('ui-desktop-settings-title');
  }, [t]);

  const labels: Record<PageSection, string> = {
    status: t('ui-desktop-section-status'),
    'paste-guard': t('ui-desktop-section-paste-guard'),
    allowlist: t('ui-desktop-section-allowlist'),
    secrets: t('ui-desktop-section-secrets'),
    scope: t('ui-desktop-section-scope'),
    limits: t('ui-desktop-section-limits', { platform: settings.platform }),
    startup: t('ui-desktop-section-startup'),
    appearance: t('ui-desktop-section-appearance'),
    diagnostics: t('ui-desktop-section-diagnostics'),
    about: t('ui-desktop-section-about'),
  };

  return (
    <div className="min-h-screen bg-canvas text-fg">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <header className="flex items-center gap-3">
          <ShieldMark className="size-10" />
          <div>
            <h1 className="text-xl font-bold tracking-tight">{t('ui-desktop-settings-title')}</h1>
            <p className="text-sm text-fg-muted">{t('ui-desktop-settings-subtitle')}</p>
          </div>
        </header>
        <div className="mt-6 flex gap-6">
          <SideNav labels={labels} />
          <main className="grid min-w-0 flex-1 gap-5">
            <MissedNoticeBanner />
            <Section id="status" title={labels.status}>
              <StatusCard status={status} />
            </Section>
            <Section
              id="paste-guard"
              title={labels['paste-guard']}
              description={t('ui-desktop-section-paste-guard-desc')}
            >
              <PasteGuardSwitches />
            </Section>
            <Section
              id="allowlist"
              title={labels.allowlist}
              description={t('ui-desktop-section-allowlist-desc')}
            >
              <Allowlist />
            </Section>
            <Section
              id="secrets"
              title={labels.secrets}
              description={t('ui-desktop-section-secrets-desc')}
            >
              <SecretsManager />
            </Section>
            <Section
              id="scope"
              title={labels.scope}
              description={t('ui-desktop-section-scope-desc')}
            >
              <ScopeTable platform={settings.platform} status={status} />
            </Section>
            <Section id="limits" title={labels.limits}>
              <PlatformLimits platform={settings.platform} />
            </Section>
            <Section
              id="startup"
              title={labels.startup}
              description={t('ui-desktop-section-startup-desc')}
            >
              <StartupSettings platform={settings.platform} />
            </Section>
            <Section
              id="appearance"
              title={labels.appearance}
              description={t('ui-desktop-section-appearance-desc')}
            >
              <div className="flex flex-wrap gap-6">
                <LocaleSwitcher />
                <ThemeSwitcher />
              </div>
            </Section>
            <Section
              id="diagnostics"
              title={labels.diagnostics}
              description={t('ui-desktop-section-diagnostics-desc')}
            >
              <Diagnostics />
            </Section>
            <Section id="about" title={labels.about}>
              <About />
            </Section>
          </main>
        </div>
      </div>
    </div>
  );
}
