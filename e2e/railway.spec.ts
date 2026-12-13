import { test, expect } from '@playwright/test';

test('a keyboard player joins the rails, rides the train and keeps a delivery after reloading', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/village?town');
  await page.getByRole('link', { name: 'Play railway' }).click();
  const send = page.getByRole('button', { name: 'Send train' });
  await expect(send).toBeDisabled();
  await page.locator('[data-hint]').press('Enter');
  await send.press('Enter');
  await page.getByRole('button', { name: 'Wide view' }).click({ timeout: 2500 });
  await expect(page.getByRole('button', { name: 'Ride along' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('rabbit got a present', { timeout: 12000 });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Peppermint Point' })).toBeVisible();
  await page.getByRole('button', { name: 'Hearth Square, delivered' }).click();
  await page.locator('[data-hint]').press('Enter');
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(send).toBeDisabled();
});

test('a small phone can help the whole town without motion or a second builder', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 },
    isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  try {
    await page.goto('/village?town&railway');
    for (let i = 0; i < 8; i++) {
      const send = page.getByRole('button', { name: 'Send train' });
      const hint = page.getByRole('button', { name: 'Hint', exact: true });
      await expect(send).toBeVisible();
      for (let j = 0; j < 63 && !await send.isEnabled(); j++) {
        if (!await page.locator('[data-hint]').count()) await hint.tap();
        await page.locator('[data-hint]').tap();
      }
      await send.tap();
      await expect(page.getByRole('status')).toContainText('got a present', { timeout: 1800 });
      await page.getByRole('button', { name: i === 7 ? 'Ride again' : 'Next stop' }).tap();
    }
    await expect(page.getByRole('button', { name: /, delivered/ })).toHaveCount(8);
    await page.getByRole('link', { name: 'Our town' }).tap();
    await expect(page.getByText('0 of 21 homes')).toBeVisible();
  } finally {
    await page.close();
  }
});
