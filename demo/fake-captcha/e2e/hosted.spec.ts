import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { PORT } from '../playwright.config';
import { commandFor, HOSTED_HOST, PLATFORMS } from '../public/commands.js';
import { copied, recordClipboard } from './helpers';

// .dev is HSTS-preloaded, so the browser only asks for https://…pages.dev/. Every request to it
// (or to a preview subdomain) is answered from the local server, with the response headers
// Cloudflare Pages would add from public/_headers, so the strict CSP is exercised too.
const PAGES_HEADERS = Object.fromEntries(
  readFileSync(new URL('../public/_headers', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => /^\s+\S/.test(line))
    .map((line) => {
      const i = line.indexOf(':');
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
);

async function serveAs(page: Page, host: string): Promise<void> {
  await page.route(`https://${host}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const response = await route.fetch({ url: `http://127.0.0.1:${PORT}${path}` });
    await route.fulfill({ response, headers: { ...response.headers(), ...PAGES_HEADERS } });
  });
}

test.use({ locale: 'en-US' });

test.beforeEach(async ({ page }) => {
  await recordClipboard(page);
});

test('the headers file sets the CSP', () => {
  expect(PAGES_HEADERS['Content-Security-Policy']).toContain("script-src 'self'");
});

test('on the hosted copy the box copies the command, like on localhost', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await serveAs(page, HOSTED_HOST);
  await page.goto(`https://${HOSTED_HOST}/`);
  expect(await page.evaluate(() => location.hostname)).toBe(HOSTED_HOST);
  for (const platform of PLATFORMS) {
    await page.getByLabel('Platform').selectOption(platform);
    await page.getByRole('button', { name: 'I am not a robot' }).click();
    await expect(page.locator('#step-list li')).toHaveCount(3);
    await expect(page.locator('#notice')).toBeHidden();
  }
  expect(await copied(page)).toEqual(PLATFORMS.map(commandFor));
  expect(errors).toEqual([]);
});

test('a preview deployment of the same project writes nothing', async ({ page }) => {
  const preview = `abc123.${HOSTED_HOST}`;
  await serveAs(page, preview);
  await page.goto(`https://${preview}/`);
  await page.getByRole('button', { name: 'I am not a robot' }).click();
  await expect(page.locator('#notice')).toContainText('runs only on localhost or');
  expect(await copied(page)).toEqual([]);
});

test('the page says it is a demo: title, noindex and the footer', async ({ page }) => {
  await serveAs(page, HOSTED_HOST);
  await page.goto(`https://${HOSTED_HOST}/`);
  await expect(page).toHaveTitle(/PasteWarden/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.locator('footer')).toContainText('PasteWarden demo target, harmless command');
});
