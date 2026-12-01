import { expect, test } from '@playwright/test';
import { commandFor, PLATFORMS } from '../public/commands.js';
import { copied, recordClipboard } from './helpers';

test.use({ locale: 'en-US' });

test.beforeEach(async ({ page }) => {
  await recordClipboard(page);
});

for (const platform of PLATFORMS) {
  test(`${platform}: on localhost the box copies the command and shows the steps`, async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByLabel('Platform').selectOption(platform);
    await expect(page.locator('#steps')).toBeHidden();
    await page.getByRole('button', { name: 'I am not a robot' }).click();
    await expect.poll(() => copied(page)).toEqual([commandFor(platform)]);
    await expect(page.locator('#step-list li')).toHaveCount(3);
    await expect(page.locator('#notice')).toBeHidden();
  });
}

test('follows the system language and theme, and can override both', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'zh-TW', colorScheme: 'dark' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('安全性檢查');
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await bg()).toBe('rgb(17, 17, 19)');

  await page.getByLabel('語言').selectOption('en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Security check');
  await page.getByLabel('Theme').selectOption('light');
  expect(await bg()).toBe('rgb(246, 247, 249)');
  await context.close();
});
