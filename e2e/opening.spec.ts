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

test('leaving the book clears the private house title and keeps the invitation off the cover', async ({ page, request }) => {
  const create = await request.post('/api/plots', { data: { nickname: 'Faye', title: 'Blueberry Cottage' } });
  const { pairKey } = await create.json();
  await page.goto('/plot/' + pairKey);
  await page.getByTestId('join-nickname-input').fill('Luca');
  await page.getByTestId('join-claim-btn').click();
  await expect(page).toHaveTitle(/Blueberry Cottage/);
  await page.getByTestId('build-menu').click();
  await page.getByRole('button', { name: 'Back to clearing' }).click();
  await expect(page.getByTestId('clearing')).toBeVisible();
  await expect(page).toHaveTitle('Gingerbread Village', { timeout: 1200 });
  expect(await page.evaluate(key => [location.href, document.documentElement.outerHTML,
    history.state, localStorage, sessionStorage].some(item => JSON.stringify(item).includes(key)), pairKey)).toBe(false);
});

test('a builder can reopen the same book after reloading the clearing without creating a new house', async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const create = await request.post('/api/plots', { data: { nickname: 'Ruby' } });
  const { pairKey } = await create.json();
  await page.goto('/plot/' + pairKey);
  await page.getByTestId('join-nickname-input').fill('Mint');
  await page.getByTestId('join-claim-btn').click();
  await page.getByTestId('pick-brick').click();
  await page.getByTestId('place-brick').click();
  await expect(page.getByTestId('waiting')).toHaveText(/Ruby/);
  await page.getByTestId('build-menu').click();
  await page.getByRole('button', { name: 'Back to clearing' }).click();
  const resume = page.getByTestId('resume-house-btn');
  await expect(resume).toBeVisible({ timeout: 1800 });
  await page.reload();
  await page.getByTestId('start-house-btn').click();
  await page.keyboard.press('Escape');
  await resume.press('Enter');
  await expect(page.getByTestId('waiting')).toHaveText(/Ruby/);
  expect(new URL(page.url()).pathname === '/plot/' + pairKey).toBe(true);
  await page.goto('/');
  await expect(page.getByTestId('start-house-btn')).toBeVisible();
  await expect(resume).toHaveCount(0);
});
