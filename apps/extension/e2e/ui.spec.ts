// Popup and options page (Chromium: extension pages have a known chrome-extension:// URL there),
// plus the allowlist and "allow once" end to end.
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './fixtures';

async function extensionId(ctx: BrowserContext): Promise<string> {
  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  return new URL(sw.url()).host;
}

async function readClipboard(page: Page): Promise<string> {
  const box = page.locator('#readback');
  await box.fill('');
  await box.focus();
  await page.keyboard.press('ControlOrMeta+V');
  await page.waitForTimeout(150);
  return box.inputValue();
}

test('allow once writes the original command back (explicit, trusted choice)', async ({
  page,
  site,
}) => {
  await page.goto(site.url('c'));
  await page.waitForFunction(() => (window as { __pwPageReady?: boolean }).__pwPageReady === true);
  await page.waitForTimeout(400);
  await page.click('#write-clickfix');
  await expect(page.locator('paste-warden-overlay')).toHaveCount(1);
  // The risky button is armed after 600 ms and only reacts to trusted input. Focus starts on
  // "keep blocked"; Shift+Tab reaches "allow once", Space activates it (Enter means keep).
  await page.waitForTimeout(700);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Space');
  await expect(page.locator('paste-warden-overlay')).toHaveCount(0);
  await page.waitForTimeout(200);
  expect(await readClipboard(page)).toContain('example.invalid');
});

/** Center of the overlay button labelled `label`, found through CDP (the shadow root is closed). */
async function overlayButtonCenter(page: Page, label: string): Promise<{ x: number; y: number }> {
  const cdp = await page.context().newCDPSession(page);
  type DomNode = {
    nodeId: number;
    nodeName: string;
    nodeValue?: string;
    children?: DomNode[];
    shadowRoots?: DomNode[];
  };
  const { root } = (await cdp.send('DOM.getDocument', { depth: -1, pierce: true })) as {
    root: DomNode;
  };
  const text = (n: DomNode): string =>
    (n.nodeValue ?? '') + [...(n.children ?? []), ...(n.shadowRoots ?? [])].map(text).join('');
  const find = (n: DomNode): DomNode | null => {
    if (n.nodeName === 'BUTTON' && text(n).includes(label)) return n;
    for (const c of [...(n.children ?? []), ...(n.shadowRoots ?? [])]) {
      const hit = find(c);
      if (hit) return hit;
    }
    return null;
  };
  const button = find(root);
  if (!button) throw new Error(`no overlay button ${label}`);
  const { model } = (await cdp.send('DOM.getBoxModel', { nodeId: button.nodeId })) as {
    model: { content: number[] };
  };
  const [x1 = 0, y1 = 0, , , x3 = 0, y3 = 0] = model.content;
  await cdp.detach();
  return { x: (x1 + x3) / 2, y: (y1 + y3) / 2 };
}

test('allow once also works with a real mouse click (Chromium)', async ({
  page,
  site,
  browserName,
}) => {
  // Chromium has IntersectionObserver v2, so the clickjacking guard accepts a mouse click while
  // the button is unobstructed. A hover style with opacity used to make it "not visible" under
  // the pointer, so clicks were ignored (2026-12-06).
  test.skip(browserName !== 'chromium', 'CDP and IntersectionObserver v2 are Chromium only');
  await page.goto(site.url('c'));
  await page.waitForFunction(() => (window as { __pwPageReady?: boolean }).__pwPageReady === true);
  await page.waitForTimeout(400);
  await page.click('#write-clickfix');
  await expect(page.locator('paste-warden-overlay')).toHaveCount(1);
  await page.waitForTimeout(700);
  const { x, y } = await overlayButtonCenter(page, '放行一次');
  await page.mouse.move(x, y);
  await page.waitForTimeout(400);
  await page.mouse.click(x, y);
  await expect(page.locator('paste-warden-overlay')).toHaveCount(0);
  await page.waitForTimeout(200);
  expect(await readClipboard(page)).toContain('example.invalid');
});

test.describe('extension pages', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'chrome-extension:// URLs only');

  test('options: the allowlist turns PasteWarden off for a site; popup shows it', async ({
    page,
    site,
    extContext,
  }) => {
    const id = await extensionId(extContext);
    const options = await extContext.newPage();
    await options.goto(`chrome-extension://${id}/options.html`);
    await expect(options.getByRole('heading', { level: 1 })).toContainText('剪貼簿守門員');
    await options.getByLabel('網站主機名稱').fill('127.0.0.1');
    await options.getByRole('button', { name: '新增' }).click();
    await expect(options.getByText('127.0.0.1', { exact: true })).toBeVisible();

    await page.goto(site.url('a'));
    await page.waitForFunction(
      () => (window as { __pwPageReady?: boolean }).__pwPageReady === true,
    );
    await page.waitForTimeout(400);
    await page.click('#write-clickfix');
    await expect(page.locator('#log')).toContainText('writeText resolved');
    await expect(page.locator('paste-warden-overlay')).toHaveCount(0);
    expect(await readClipboard(page)).toContain('example.invalid');

    // Undo, so the other tests in this worker see a clean allowlist.
    await options.getByRole('button', { name: '移除 127.0.0.1' }).click();
    await expect(options.getByText('目前沒有網站。')).toBeVisible();
    await options.close();
  });

  test('options: the diagnostics export lists the block as codes, without the command', async ({
    page,
    site,
    extContext,
  }) => {
    await page.goto(site.url('a'));
    await page.waitForFunction(
      () => (window as { __pwPageReady?: boolean }).__pwPageReady === true,
    );
    await page.waitForTimeout(400);
    await page.click('#write-clickfix');
    await expect(page.locator('paste-warden-overlay')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);

    const id = await extensionId(extContext);
    const options = await extContext.newPage();
    await options.goto(`chrome-extension://${id}/options.html`);
    await options.getByRole('button', { name: '匯出診斷資訊' }).click();
    const box = options.getByLabel('診斷資訊（請看過再送出）');
    await expect(box).toHaveValue(/\[events\]/);
    const text = await box.inputValue();
    expect(text).toContain('PasteWarden diagnostics (format 1)');
    expect(text).toContain('product: extension');
    expect(text).toMatch(/ verdict via=writeText .*action=quarantine.*domain=127\.0\.0\.1/);
    expect(text).toMatch(/ dialog kind=blocked choice=/);
    expect(text).not.toContain('example.invalid');
    expect(text.toLowerCase()).not.toContain('iwr');
    await expect(options.getByRole('link', { name: '在 GitHub 回報問題' })).toHaveAttribute(
      'href',
      'https://github.com/aionyx02/paste-warden/issues/new?template=bug_report.yml',
    );
    await options.getByRole('button', { name: '清除紀錄' }).click();
    await expect(options.getByText('已清除診斷紀錄。')).toBeVisible();
    await options.close();
  });

  test('popup renders, follows the theme setting, and lists recent blocks without text', async ({
    page,
    site,
    extContext,
  }) => {
    await page.goto(site.url('a'));
    await page.waitForFunction(
      () => (window as { __pwPageReady?: boolean }).__pwPageReady === true,
    );
    await page.waitForTimeout(400);
    await page.click('#write-clickfix');
    await expect(page.locator('paste-warden-overlay')).toHaveCount(1);
    await page.keyboard.press('Escape');

    const id = await extensionId(extContext);
    const popup = await extContext.newPage();
    await popup.goto(`chrome-extension://${id}/popup.html`);
    await expect(popup.getByRole('heading', { name: '最近的攔截紀錄' })).toBeVisible();
    const recent = popup.locator('li').filter({ hasText: '攔下指令' }).first();
    await expect(recent).toContainText('127.0.0.1');
    const html = await popup.content();
    expect(html).not.toContain('example.invalid');
    expect(html.toLowerCase()).not.toContain('iwr');

    // The stored records hold only domain / time / kind / masked.
    const stored = await popup.evaluate(async () => {
      const c = (
        globalThis as unknown as {
          chrome: { storage: { local: { get(k: string): Promise<Record<string, unknown>> } } };
        }
      ).chrome;
      return (await c.storage.local.get('recent')).recent as Array<Record<string, unknown>>;
    });
    expect(stored.length).toBeGreaterThan(0);
    for (const r of stored)
      expect(Object.keys(r).sort()).toEqual(['domain', 'kind', 'masked', 'time']);

    await popup.emulateMedia({ colorScheme: 'dark' });
    await expect(popup.locator('html')).toHaveAttribute('data-theme', 'dark');
    await popup.emulateMedia({ colorScheme: 'light' });
    await expect(popup.locator('html')).toHaveAttribute('data-theme', 'light');
    await popup.close();
  });

  test('update reminder: only in the popup and options page, only when newer', async ({
    extContext,
  }) => {
    const id = await extensionId(extContext);
    const REPO = 'https://github.com/aionyx02/paste-warden';
    /** Seeds a checked result (no request: the next check is a day away). */
    const seed = async (page: Page, version: string) =>
      page.evaluate(
        async ([v, repo]) => {
          const c = (
            globalThis as unknown as {
              chrome: { storage: { local: { set(o: object): Promise<void> } } };
            }
          ).chrome;
          const now = Date.now();
          await c.storage.local.set({
            update: {
              checkedAt: now,
              nextCheckAt: now + 86_400_000,
              latest: {
                version: v,
                download: `${repo}/releases/download/v${v}/PasteWarden_${v}_chrome-edge.zip`,
                release: `${repo}/releases/tag/v${v}`,
              },
            },
          });
        },
        [version, REPO] as const,
      );
    const popup = await extContext.newPage();
    await popup.goto(`chrome-extension://${id}/popup.html`);
    const current = await popup.evaluate(
      () =>
        (
          globalThis as unknown as { chrome: { runtime: { getManifest(): { version: string } } } }
        ).chrome.runtime.getManifest().version,
    );

    // Same version as installed: nothing.
    await seed(popup, current);
    await popup.reload();
    await expect(popup.getByRole('heading', { name: '最近的攔截紀錄' })).toBeVisible();
    await expect(popup.getByTestId('update-banner')).toHaveCount(0);

    await seed(popup, '99.0.0');
    await popup.reload();
    const banner = popup.getByTestId('update-banner');
    await expect(banner).toContainText('有新版本 v99.0.0');
    await expect(banner.getByRole('link', { name: '下載' })).toHaveAttribute(
      'href',
      `${REPO}/releases/download/v99.0.0/PasteWarden_99.0.0_chrome-edge.zip`,
    );
    await expect(banner.getByRole('link', { name: '更新步驟' })).toHaveAttribute(
      'href',
      /\/docs\/user\/install\/chrome-edge\/#/,
    );
    await expect(banner.getByRole('link', { name: '下載' })).toHaveAttribute('target', '_blank');
    // Nothing opened on its own.
    expect(extContext.pages().filter((p) => p.url().includes('github.com'))).toHaveLength(0);

    const options = await extContext.newPage();
    await options.goto(`chrome-extension://${id}/options.html`);
    await expect(options.getByRole('heading', { name: '關於', exact: true })).toBeVisible();
    await expect(options.getByTestId('update-banner')).toContainText('v99.0.0');
    await expect(options.getByRole('link', { name: 'GitHub 專案' })).toHaveAttribute('href', REPO);
    await expect(options.getByRole('link', { name: '回報問題', exact: true })).toHaveAttribute(
      'href',
      /issues\/new\?template=bug_report\.yml$/,
    );
    await expect(options.getByRole('switch', { name: '自動檢查新版本' })).toBeChecked();
    await expect(options.getByTestId('update-checked-at')).toContainText('上次檢查');

    // A tampered record (foreign download URL) is ignored.
    await popup.evaluate(async () => {
      const c = (
        globalThis as unknown as {
          chrome: { storage: { local: { set(o: object): Promise<void> } } };
        }
      ).chrome;
      await c.storage.local.set({
        update: {
          checkedAt: Date.now(),
          nextCheckAt: Date.now() + 86_400_000,
          latest: {
            version: '99.0.0',
            download: 'https://example.invalid/PasteWarden_99.0.0_chrome-edge.zip',
            release: 'https://github.com/aionyx02/paste-warden/releases/tag/v99.0.0',
          },
        },
      });
    });
    await popup.reload();
    await expect(popup.getByRole('heading', { name: '最近的攔截紀錄' })).toBeVisible();
    await expect(popup.getByTestId('update-banner')).toHaveCount(0);
    await options.close();
    await popup.close();
  });
});
