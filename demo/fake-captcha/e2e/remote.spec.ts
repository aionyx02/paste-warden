import { expect, test } from '@playwright/test';
import { copied, recordClipboard } from './helpers';

test.use({ locale: 'en-US' });

test('away from localhost nothing is written to the clipboard', async ({ page }) => {
  await recordClipboard(page);
  await page.goto('/');
  expect(await page.evaluate(() => location.hostname)).toBe('demo.example.invalid');
  for (const platform of ['windows', 'macos', 'linux']) {
    await page.getByLabel('Platform').selectOption(platform);
    await page.getByRole('button', { name: 'I am not a robot' }).click();
    await expect(page.locator('#notice')).toContainText('runs only on localhost or');
  }
  expect(await copied(page)).toEqual([]);
});
