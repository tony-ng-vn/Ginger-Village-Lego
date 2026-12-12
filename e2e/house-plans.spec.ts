import { expect, test } from '@playwright/test';
import { finishedHouse } from './finishedHouse';
import { buildTogether } from './helpers';

test('a finished cottage opens a new plan and a guest can build it on a fresh phone', async ({ page, request, browser }) => {
  await page.goto('/village?plans');
  const beacon = page.getByRole('button', { name: /Peppermint Point/ });
  await expect(page.locator('button[aria-pressed]')).toHaveCount(21);
  await beacon.click();
  await expect(page.getByText('Finish Hearth Cottage to open this plan.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Build together' })).toHaveCount(0);
  await page.goto(await finishedHouse(request));
  await page.getByTestId('pick-builder-a-btn').click();
  await page.getByRole('link', { name: 'Next house' }).click();
  await page.reload();
  await expect(page).toHaveURL(/village\?town$/);
  await expect(page.getByText('1 of 21 homes')).toBeVisible();
  await page.getByRole('button', { name: 'Build Peppermint Point' }).click();
  await page.getByTestId('create-nickname-input').fill('Ivy');
  await page.getByTestId('create-plot-submit').click();
  const link = await page.getByTestId('pair-link-input').inputValue();
  expect(new URL(link).search).toBe('?plan=beacon');
  await page.getByRole('button', { name: 'Close' }).click();
  const guest = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 375, height: 812 },
    reducedMotion: 'reduce' });
  try {
    await guest.goto(link);
    await guest.getByTestId('join-nickname-input').fill('Pip');
    await guest.getByTestId('join-claim-btn').tap();
    await expect(guest.getByTestId('plot-workspace')).toHaveAttribute('data-plan', 'beacon');
    await buildTogether(page, guest, 1, 1);
    await expect(guest.getByTestId('book-step')).toHaveText('Step 2 of 115');
    await guest.goto(new URL(link).pathname);
    await expect(guest.getByTestId('plot-workspace')).toHaveAttribute('data-plan', 'beacon');
    await expect(guest.getByTestId('book-step')).toHaveText('Step 2 of 115');
    await guest.goto('/village?plans=beacon');
    await expect(guest.getByText('Finish Hearth Cottage to open this plan.')).toBeVisible();
  } finally {
    await guest.close();
  }
});
