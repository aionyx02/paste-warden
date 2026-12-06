// "About PasteWarden" in the userscript manager's menu (docs/spec/update-check.md): opens the
// docs site. Updates themselves are the manager's job (@updateURL / @downloadURL).

export const ABOUT_URL = 'https://aionyx02.github.io/paste-warden/';

export interface AboutEnv {
  /** GM_openInTab, when granted. */
  openInTab?: (url: string, options: { active: boolean; insert: boolean }) => unknown;
  /** window.open. */
  open: (url: string, target: string, features: string) => unknown;
}

/** Opens the docs site in a new tab: the manager's API first, else window.open. */
export function openAbout(env: AboutEnv): void {
  if (typeof env.openInTab === 'function') {
    try {
      env.openInTab(ABOUT_URL, { active: true, insert: true });
      return;
    } catch {
      // Fall through to window.open.
    }
  }
  try {
    env.open(ABOUT_URL, '_blank', 'noopener,noreferrer');
  } catch {
    // Blocked: nothing else to do.
  }
}
