import { expect, test } from '@playwright/test';
import { finishedHouse } from './finishedHouse';

test('a reopened build plays locally, skips waiting, and lets a builder pause and scrub', async ({ page, request }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(await finishedHouse(request));
  await page.getByTestId('pick-builder-b-btn').click();
  const writes: string[] = [];
  page.on('request', req => {
    if (req.url().endsWith('/commands')) writes.push(req.method());
  });
  await page.getByRole('button', { name: 'Watch timelapse' }).click({ timeout: 5500 });
  const slider = page.getByRole('slider', { name: 'Bricks in view' });
  await expect(slider).toHaveAttribute('max', '230');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Pause' }).click();
  await slider.press('End');
  await expect(slider).toHaveValue('230');
  await page.getByRole('button', { name: 'Replay', exact: true }).click();
  await expect.poll(async () => Number(await slider.inputValue())).toBeLessThan(20);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('lights-on-finale-banner')).toBeVisible();
  expect(writes).toEqual([]);
});
