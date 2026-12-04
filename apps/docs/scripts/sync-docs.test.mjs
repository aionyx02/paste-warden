import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  extractTitle,
  outline,
  outlineMismatch,
  REPO,
  rewriteLinks,
  themedCharts,
  toStarlightPage,
} from './sync-docs.mjs';

test('extracts the first heading as the title', () => {
  const { title, body } = extractTitle('# 威脅模型\n\n> intro\n\n## 1. 保護什麼\n');
  assert.equal(title, '威脅模型');
  assert.equal(body, '> intro\n\n## 1. 保護什麼\n');
});

test('rewrites relative links to GitHub and leaves others alone', () => {
  const md = [
    '[roadmap](plan/roadmap.md#8)',
    '[rules](../rules/)',
    '[abs](https://example.invalid/x)',
    '[anchor](#top)',
    '[outside](../../etc/passwd)',
  ].join('\n');
  const out = rewriteLinks(md, 'docs/THREAT_MODEL.md');
  assert.match(out, new RegExp(`\\(${REPO}/blob/dev/docs/plan/roadmap.md#8\\)`));
  assert.match(out, new RegExp(`\\(${REPO}/tree/dev/rules/\\)`));
  assert.match(out, /\(https:\/\/example\.invalid\/x\)/);
  assert.match(out, /\(#top\)/);
  assert.match(out, /\(\.\.\/\.\.\/etc\/passwd\)/);
});

test('produces Starlight frontmatter with an edit link to the source', () => {
  const page = toStarlightPage('# Title "x"\n\nbody', 'docs/spec/detection-rules.md', 20);
  assert.match(page, /^---\ntitle: "Title \\"x\\""\n/);
  assert.match(page, /editUrl: ".*\/edit\/dev\/docs\/spec\/detection-rules.md"/);
  assert.match(page, /order: 20/);
  assert.ok(page.endsWith('body'));
});

test('report charts become a light and a dark image under the chart base', () => {
  const out = themedCharts(
    'x\n![Attacker "success"](rounds.svg)\n![x](https://e.invalid/a.svg)',
    '/docs/dev/r/',
  );
  assert.match(
    out,
    /<img class="pw-chart-light" src="\/docs\/dev\/r\/rounds\.svg" alt="Attacker &quot;success&quot;" \/>/,
  );
  assert.match(out, /<img class="pw-chart-dark" src="\/docs\/dev\/r\/rounds-dark\.svg"/);
  // Only local chart names are rewritten.
  assert.match(out, /!\[x\]\(https:\/\/e\.invalid\/a\.svg\)/);
});

test('the note follows the page language', () => {
  const zh = toStarlightPage('# T\n\nbody', 'docs/THREAT_MODEL.md', 10, '威脅模型', 'zh-TW');
  const en = toStarlightPage('# T\n\nbody', 'docs/THREAT_MODEL.en.md', 10, 'Threat model', 'en');
  assert.match(zh, /:::note\[自動產生\]/);
  assert.doesNotMatch(zh, /Generated/);
  assert.match(en, /:::note\[Generated\]/);
  assert.doesNotMatch(en, /自動產生/);
  assert.match(en, /label: "Threat model"/);
});

test('outline: heading levels and numbers, code fences ignored', () => {
  const md = '# 標題\n## 1. 原則\n```sh\n# comment\n```\n### 3.1 訊號\n### 規則一覽\n';
  assert.deepEqual(outline(md), ['#', '## 1.', '### 3.1', '###']);
});

test('a translation with a missing or renumbered section is caught', () => {
  const zh = '# 標題\n## 1. 甲\n## 2. 乙\n';
  assert.deepEqual(outlineMismatch(zh, '# Title\n## 1. A\n## 2. B\n'), []);
  assert.equal(outlineMismatch(zh, '# Title\n## 1. A\n').length, 1);
  assert.equal(outlineMismatch(zh, '# Title\n## 1. A\n## 3. B\n').length, 1);
});
