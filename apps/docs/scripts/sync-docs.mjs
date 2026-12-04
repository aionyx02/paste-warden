// Copies the canonical specs from ../../docs into the Starlight content tree at build time, so
// the site never drifts from the repo. Edit the originals; the copies are gitignored.
//
// Each page has one source per language (2026-12-04: switching the language used to leave these
// pages in their only language): the Traditional Chinese file goes to the root locale, the
// English one to `en/`. Both must exist and have the same heading outline (checked here).
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = 'https://github.com/aionyx02/paste-warden';
export const BRANCH = 'dev';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..');
const contentDir = join(here, '..', 'src', 'content', 'docs');
/** Output folder per locale (root = zh-TW). */
const OUT = {
  'zh-TW': join(contentDir, 'dev', 'generated'),
  en: join(contentDir, 'en', 'dev', 'generated'),
};
export const LOCALES = /** @type {const} */ (['zh-TW', 'en']);
// Charts are served from public/ (gitignored): the page shows the light or the dark SVG
// depending on Starlight's data-theme, which a plain Markdown image cannot do.
const chartDir = join(here, '..', 'public', 'dev', 'redteam-report');
const base = process.env.DOCS_BASE ?? '/docs/';

/**
 * @typedef {{ source: Record<'zh-TW' | 'en', string>, slug: string, order: number,
 *   label: Record<'zh-TW' | 'en', string> }} SyncedPage
 */

/** phase-5.md §5.13: `redteam report --out redteam/reports` output, when it exists. */
/** @type {SyncedPage} */
export const REPORT = {
  source: { 'zh-TW': 'redteam/reports/report.zh-TW.md', en: 'redteam/reports/report.md' },
  slug: 'redteam-report',
  order: 30,
  label: { 'zh-TW': '紅藍隊報表', en: 'Red-team report' },
};

/** @type {SyncedPage[]} */
export const SOURCES = [
  {
    source: { 'zh-TW': 'docs/THREAT_MODEL.md', en: 'docs/THREAT_MODEL.en.md' },
    slug: 'threat-model',
    order: 10,
    label: { 'zh-TW': '威脅模型', en: 'Threat model' },
  },
  {
    source: { 'zh-TW': 'docs/spec/detection-rules.md', en: 'docs/spec/detection-rules.en.md' },
    slug: 'detection-rules',
    order: 20,
    label: { 'zh-TW': '偵測規格', en: 'Detection spec' },
  },
];

/** Heading levels and section numbers (`## 3.`, `### 5.4`), outside code fences. */
export function outline(markdown) {
  const out = [];
  let fence = false;
  for (const line of markdown.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (fence) continue;
    const m = line.match(/^(#{1,6})\s+(\d+(?:\.\d+)*\.?)?/);
    if (m) out.push(`${m[1]} ${m[2] ?? ''}`.trim());
  }
  return out;
}

/** Problems when a translation's heading outline differs from the source's. */
export function outlineMismatch(source, translation) {
  const a = outline(source);
  const b = outline(translation);
  const problems = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      problems.push(`heading ${i + 1}: "${a[i] ?? '(none)'}" vs "${b[i] ?? '(none)'}"`);
      break;
    }
  }
  return problems;
}

/** Splits off the first `# Title` line. */
export function extractTitle(markdown) {
  const match = markdown.match(/^#\s+(.+?)\s*$/m);
  if (!match) return { title: 'Untitled', body: markdown };
  const body = markdown.slice(0, match.index) + markdown.slice(match.index + match[0].length);
  return { title: match[1], body: body.replace(/^\s*\n/, '') };
}

/** Relative links would break once the file moves; point them at the file on GitHub. */
export function rewriteLinks(markdown, sourcePath) {
  const sourceDir = posix.dirname(sourcePath);
  return markdown.replace(/(!?\[[^\]]*\]\()([^)\s]+)(\))/g, (whole, open, target, close) => {
    if (/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(target)) return whole;
    const [path, hash = ''] = target.split('#');
    const resolved = posix.normalize(posix.join(sourceDir, path));
    if (resolved.startsWith('..')) return whole;
    const kind = path.endsWith('/') ? 'tree' : 'blob';
    return `${open}${REPO}/${kind}/${BRANCH}/${resolved}${hash ? `#${hash}` : ''}${close}`;
  });
}

/**
 * `![alt](name.svg)` -> a light and a dark <img>; theme.css hides the one that does not match
 * Starlight's resolved theme. `chartBase` is the URL the SVGs are copied to.
 */
export function themedCharts(markdown, chartBase) {
  return markdown.replace(/!\[([^\]]*)\]\(([a-z0-9-]+)\.svg\)/g, (_, alt, name) => {
    const a = alt.replace(/"/g, '&quot;');
    return [
      `<img class="pw-chart-light" src="${chartBase}${name}.svg" alt="${a}" />`,
      `<img class="pw-chart-dark" src="${chartBase}${name}-dark.svg" alt="${a}" />`,
    ].join('\n');
  });
}

function yamlString(value) {
  return JSON.stringify(value);
}

const NOTE = {
  'zh-TW': (src) =>
    [
      ':::note[自動產生]',
      `本頁在建置時由 [\`${src}\`](${REPO}/blob/${BRANCH}/${src}) 複製而來，請修改原始檔。`,
      ':::',
    ].join('\n'),
  en: (src) =>
    [
      ':::note[Generated]',
      `This page is copied from [\`${src}\`](${REPO}/blob/${BRANCH}/${src}) at build time; edit the source file.`,
      ':::',
    ].join('\n'),
};

export function toStarlightPage(markdown, sourcePath, order, label, locale = 'zh-TW') {
  const { title, body } = extractTitle(markdown);
  const editUrl = `${REPO}/edit/${BRANCH}/${sourcePath}`;
  const front = [
    '---',
    `title: ${yamlString(title)}`,
    `editUrl: ${yamlString(editUrl)}`,
    'sidebar:',
    `  order: ${order}`,
    ...(label ? [`  label: ${yamlString(label)}`] : []),
    '---',
    '',
    NOTE[locale](sourcePath),
    '',
  ].join('\n');
  return front + rewriteLinks(body, sourcePath);
}

function write(page, locale, markdown) {
  const out = join(OUT[locale], `${page.slug}.md`);
  const src = page.source[locale];
  writeFileSync(out, toStarlightPage(markdown, src, page.order, page.label[locale], locale));
  console.log(`synced ${src} -> ${relative(repoRoot, out)}`);
}

/** Reads both languages of `page`; throws if one is missing or the outlines differ. */
function readPair(page, transform = (md) => md) {
  const md = {};
  for (const locale of LOCALES) {
    const path = join(repoRoot, page.source[locale]);
    if (!existsSync(path))
      throw new Error(`missing ${page.source[locale]} (each page needs both languages)`);
    md[locale] = transform(readFileSync(path, 'utf8'));
  }
  const problems = outlineMismatch(md['zh-TW'], md.en);
  if (problems.length > 0) {
    throw new Error(
      `${page.source.en} is out of step with ${page.source['zh-TW']}: ${problems.join('; ')}`,
    );
  }
  return md;
}

export function sync() {
  for (const dir of Object.values(OUT)) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
  }
  for (const page of SOURCES) {
    const md = readPair(page);
    for (const locale of LOCALES) write(page, locale, md[locale]);
  }
  syncReport();
}

function syncReport() {
  rmSync(chartDir, { recursive: true, force: true });
  const enSource = join(repoRoot, REPORT.source.en);
  if (!existsSync(enSource)) {
    console.log(`no ${REPORT.source.en}: red-team report page skipped`);
    return;
  }
  mkdirSync(chartDir, { recursive: true });
  const srcDir = dirname(enSource);
  for (const name of readdirSync(srcDir).filter((n) => n.endsWith('.svg'))) {
    copyFileSync(join(srcDir, name), join(chartDir, name));
  }
  const md = readPair(REPORT, (m) => themedCharts(m, `${base}dev/redteam-report/`));
  for (const locale of LOCALES) write(REPORT, locale, md[locale]);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) sync();
