// Runs before first paint (blocking, tiny): applies the last theme this app's pages used, so a
// window opened with a manual theme opposite to the OS doesn't flash the OS theme while the
// settings load (2026-12-04 audit). The pages mirror the setting into localStorage
// (`paste-warden:theme`, @paste-warden/ui THEME_STORAGE_KEY); ThemeProvider takes over once
// React renders. Same logic as apps/web/public/boot.js.
(() => {
  let mode = null;
  try {
    mode = localStorage.getItem('paste-warden:theme');
  } catch {
    // Storage blocked: follow the OS (the CSS default).
  }
  const dark =
    mode === 'dark' ||
    (mode !== 'light' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.style.colorScheme = dark ? 'dark' : 'light';
})();
