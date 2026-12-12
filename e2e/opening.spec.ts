import { expect, test } from '@playwright/test';

test('a keyboard builder can open the book, change their mind and start again', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Gingerbread Village' })).toBeVisible();
  const start = page.getByTestId('start-house-btn');
  await start.focus();
  await page.keyboard.press('Enter');
  const name = page.getByTestId('create-nickname-input');
  await expect(name).toBeFocused();
  await name.fill('June');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 1500 });
  await expect(start).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(name).toBeFocused();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(start).toBeFocused();
});
