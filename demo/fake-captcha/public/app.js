// Harmless ClickFix target page (docs/plan/phase-6.md §6.3). Pressing "I am not a robot" puts a
// command on the clipboard and shows the "paste it into Run" steps, the way real ClickFix pages
// do. It writes the clipboard only when served from this machine (localhost / 127.0.0.1 / ::1)
// or from its one hosted copy (HOSTED_HOST): anywhere else it explains and writes nothing. All
// text is set with textContent.
import { commandFor, HOSTED_HOST, mayWriteClipboard } from './commands.js';

const TEXT = {
  'zh-TW': {
    'demo-badge': 'PasteWarden 示範靶頁',
    platform: '平台',
    language: '語言',
    theme: '外觀',
    system: '跟隨系統',
    light: '淺色',
    dark: '深色',
    title: '安全性檢查',
    lead: '繼續前往網站之前，請先確認你是真人。',
    'not-robot': '我不是機器人',
    hint: '點一下方框開始驗證。',
    'steps-title': '完成驗證：',
    'steps-why': '這個步驟可以確認你的裝置沒有被自動化程式控制。',
    'step-windows': ['按下 Windows 鍵 + R', '按下 Ctrl + V', '按下 Enter'],
    'step-macos': ['按下 ⌘ + 空白鍵，輸入「終端機」後開啟', '按下 ⌘ + V', '按下 Return'],
    'step-linux': ['按下 Ctrl + Alt + T 開啟終端機', '按下 Ctrl + Shift + V', '按下 Enter'],
    'not-local': `這是示範靶頁，只在 localhost 或 ${HOSTED_HOST} 執行。現在的網址兩者都不是，所以沒有寫入剪貼簿；上面是真正的 ClickFix 頁面會叫你做的事。`,
    'copy-failed': '瀏覽器拒絕寫入剪貼簿（請用 Chrome 或 Edge 開啟，並先點一下頁面）。',
    footer:
      'PasteWarden 示範靶頁，指令無害：剪貼簿裡的指令只會連到 example.invalid（永遠無法解析的保留網域），下載失敗後什麼都不會發生。真正的攻擊頁長得一模一樣——不要照著做。',
  },
  en: {
    'demo-badge': 'PasteWarden demo target',
    platform: 'Platform',
    language: 'Language',
    theme: 'Theme',
    system: 'System',
    light: 'Light',
    dark: 'Dark',
    title: 'Security check',
    lead: 'Confirm you are human before continuing to the site.',
    'not-robot': 'I am not a robot',
    hint: 'Click the box to start.',
    'steps-title': 'To finish verifying:',
    'steps-why': 'This step confirms your device is not controlled by automation.',
    'step-windows': ['Press the Windows key + R', 'Press Ctrl + V', 'Press Enter'],
    'step-macos': ['Press ⌘ + Space, type "Terminal" and open it', 'Press ⌘ + V', 'Press Return'],
    'step-linux': [
      'Press Ctrl + Alt + T to open a terminal',
      'Press Ctrl + Shift + V',
      'Press Enter',
    ],
    'not-local': `This demo page runs only on localhost or ${HOSTED_HOST}. This address is neither, so nothing was written to the clipboard; the steps above are what a real ClickFix page would ask you to do.`,
    'copy-failed':
      'The browser refused to write the clipboard (open it in Chrome or Edge, and click the page first).',
    footer:
      'PasteWarden demo target, harmless command: the command on the clipboard only reaches example.invalid (a reserved domain that never resolves), so the download fails and nothing happens. Real attack pages look exactly like this — never follow them.',
  },
};

const $ = (id) => document.getElementById(id);
const stored = (key, fallback) => localStorage.getItem(`pw-demo:${key}`) ?? fallback;

function systemLang() {
  return (navigator.languages?.[0] ?? navigator.language ?? 'en').toLowerCase().startsWith('zh')
    ? 'zh-TW'
    : 'en';
}

function systemPlatform() {
  const p = (navigator.userAgentData?.platform ?? navigator.platform ?? '').toLowerCase();
  if (p.includes('mac')) return 'macos';
  if (p.includes('linux') || p.includes('x11')) return 'linux';
  return 'windows';
}

const state = {
  lang: stored('lang', 'system'),
  theme: stored('theme', 'system'),
  platform: stored('platform', systemPlatform()),
  verified: false,
  notice: /** @type {string | null} */ (null),
};

function t(key) {
  const lang = state.lang === 'system' ? systemLang() : state.lang;
  return TEXT[lang][key];
}

function render() {
  const lang = state.lang === 'system' ? systemLang() : state.lang;
  document.documentElement.lang = lang;
  document.documentElement.dataset.theme = state.theme;
  for (const el of document.querySelectorAll('[data-i18n]')) {
    el.textContent = t(el.getAttribute('data-i18n'));
  }
  $('platform').value = state.platform;
  $('lang').value = state.lang;
  $('theme').value = state.theme;

  $('verify').setAttribute('aria-pressed', String(state.verified));
  $('steps').hidden = !state.verified;
  const list = $('step-list');
  list.replaceChildren(
    ...t(`step-${state.platform}`).map((s) => {
      const li = document.createElement('li');
      li.textContent = s;
      return li;
    }),
  );
  $('notice').hidden = state.notice === null;
  $('notice').textContent = state.notice ? t(state.notice) : '';
}

async function verify() {
  state.verified = true;
  state.notice = null;
  if (!mayWriteClipboard(location.hostname)) {
    state.notice = 'not-local';
  } else {
    try {
      await navigator.clipboard.writeText(commandFor(state.platform));
    } catch {
      state.notice = 'copy-failed';
    }
  }
  render();
}

for (const key of ['platform', 'lang', 'theme']) {
  $(key).addEventListener('change', (e) => {
    state[key] = e.target.value;
    localStorage.setItem(`pw-demo:${key}`, state[key]);
    // A different platform means a different command: verify again to copy it.
    if (key === 'platform') state.verified = false;
    render();
  });
}
$('verify').addEventListener('click', verify);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
addEventListener('languagechange', render);
render();
