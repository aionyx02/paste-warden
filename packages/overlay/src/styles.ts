import { cssVars, DARK, LIGHT } from './palette';

/**
 * Overlay CSS. Lives inside a closed shadow root, so page styles cannot reach it and it cannot
 * leak out. Colours follow `prefers-color-scheme` (the OS / browser), never the page's theme.
 * Palette: ./palette.ts, copied from packages/ui/src/styles.css so the dialogs look like the
 * desktop app (neutral surfaces, ink primary button, red / amber only as accents).
 */
export const CSS = `
:host{all:initial}
*{box-sizing:border-box}
.r{${cssVars(LIGHT)}
color-scheme:light;font:14px/1.5 Inter,"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif;color:var(--pw-fg)}
@media (prefers-color-scheme:dark){.r{${cssVars(DARK)}color-scheme:dark}.r .bd,.r dialog::backdrop{background:rgb(0 0 0/.6)}}
.bd{position:fixed;inset:0;background:rgb(0 0 0/.4)}
dialog{position:fixed;inset:0;margin:auto;height:fit-content;max-height:calc(100vh - 32px);overflow:auto;padding:0;border:1px solid var(--pw-line);border-radius:10px;background:var(--pw-surface);color:var(--pw-fg);width:min(560px,calc(100vw - 32px));max-height:none;box-shadow:0 24px 64px -16px rgb(0 0 0/.4)}
dialog::backdrop{background:rgb(0 0 0/.4)}
.hd{display:flex;gap:12px;align-items:flex-start;padding:16px 20px;border-bottom:1px solid var(--pw-line)}
.ic{flex:none;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--pw-quarantine-bg);color:var(--pw-quarantine);box-shadow:inset 0 0 0 1px var(--pw-quarantine-line)}
.warn .ic{background:var(--pw-warn-bg);color:var(--pw-warn);box-shadow:inset 0 0 0 1px var(--pw-warn-line)}
.ic svg{width:22px;height:22px}
.br{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--pw-fg-muted);letter-spacing:.02em}
.br b{color:var(--pw-fg);font-weight:700}
h2{margin:2px 0 0;font-size:17px;line-height:1.35;font-weight:650;color:var(--pw-fg)}
.rk{margin-left:auto;flex:none;font:600 12px/1 ui-monospace,Menlo,Consolas,monospace;padding:5px 8px;border-radius:999px;background:var(--pw-quarantine-bg);color:var(--pw-quarantine);box-shadow:inset 0 0 0 1px var(--pw-quarantine-line)}
.bdy{padding:16px 20px 4px}
p{margin:0 0 12px}
.src{display:flex;gap:8px;align-items:baseline;font-size:13px;color:var(--pw-fg-muted);margin-bottom:12px}
.src code{color:var(--pw-fg);word-break:break-all}
code,pre{font:12.5px/1.5 "JetBrains Mono",ui-monospace,Menlo,Consolas,monospace}
h3{font-size:13px;margin:0 0 6px;font-weight:650}
ul{margin:0 0 12px;padding:0 0 0 18px}
li{margin:2px 0}
.sec{list-style:none;padding:0;border:1px solid var(--pw-line);border-radius:6px;overflow:hidden}
.sec li{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:8px 12px;margin:0;background:var(--pw-surface-2)}
.sec li+li{border-top:1px solid var(--pw-line)}
.sec code{background:var(--pw-code);color:var(--pw-code-fg);padding:2px 8px;border-radius:4px}
details{border:1px solid var(--pw-line);border-radius:6px;margin:0 0 12px;background:var(--pw-surface-2)}
summary{cursor:pointer;padding:8px 12px;font-weight:600;font-size:13px}
summary:focus-visible,button:focus-visible{outline:2px solid var(--pw-focus);outline-offset:2px}
ol{list-style:none;margin:0;padding:0 12px 12px}
ol li{margin:0;padding:6px 0 6px 10px;border-left:2px solid var(--pw-line)}
ol li:last-child{border-left-color:var(--pw-quarantine)}
.lv{font-size:12px;color:var(--pw-fg-muted)}
.lv code{color:var(--pw-fg)}
pre{margin:4px 0 0;padding:6px 8px;border-radius:4px;background:var(--pw-code);color:var(--pw-code-fg);white-space:pre-wrap;word-break:break-all;max-height:8.5em;overflow:auto}
.ft{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;padding:12px 20px 16px}
.hint{flex:1 1 100%;font-size:12px;color:var(--pw-fg-muted);margin:0 0 4px}
button{font:inherit;font-weight:600;border-radius:8px;padding:8px 14px;cursor:pointer;border:1px solid var(--pw-line);background:var(--pw-surface-2);color:var(--pw-fg)}
button.pri{background:var(--pw-accent);border-color:var(--pw-accent);color:var(--pw-accent-fg)}
button.dan{background:var(--pw-quarantine-bg);border-color:var(--pw-quarantine-line);color:var(--pw-quarantine)}
button:not(:disabled):hover{box-shadow:inset 0 0 0 999px rgb(127 127 127/.14)}
button:disabled{opacity:.45;cursor:not-allowed}
@media (prefers-reduced-motion:no-preference){dialog{animation:pw-in .18s ease-out}@keyframes pw-in{from{opacity:0;transform:translateY(-8px)}}}
`;
