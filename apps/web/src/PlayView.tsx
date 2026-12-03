import { useLocale } from '@paste-warden/ui';
import { ArrowIcon } from './components/icons';
import { Playground } from './components/Playground';
import { EngineInfo } from './components/Sections';
import { useEngine } from './useEngine';

/** The playground view. The engine (WASM) only loads here, never on the home page. */
export default function PlayView() {
  const { t } = useLocale();
  const engine = useEngine();
  return (
    <>
      <div className="pt-10 pb-8 sm:pt-14">
        <a
          href="#top"
          className="inline-flex items-center gap-1.5 rounded-l1 text-sm font-medium text-fg-muted hover:text-fg"
        >
          <ArrowIcon className="size-4 rotate-180" />
          {t('ui-web-back-home')}
        </a>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
          {t('ui-web-playground-title')}
        </h1>
        <p className="mt-3 max-w-2xl text-lg leading-relaxed text-fg-muted text-pretty">
          {t('ui-web-play-lead')}
        </p>
      </div>
      <Playground engine={engine} />
      <EngineInfo engine={engine} />
    </>
  );
}
