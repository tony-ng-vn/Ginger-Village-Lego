import { expect, test } from '@playwright/test';

test('the invitation shows who sat down and remembers each choice', async ({ browser, request }) => {
  const create = await request.post('/api/plots', { data: { nickname: 'Ruby', title: 'Our little house' } });
  const { pairKey } = await create.json();
  await request.post('/api/plots/' + pairKey + '/claim', { data: { slot: 'B', nickname: 'Mint' } });
  const first = await browser.newPage({ viewport: { width: 744, height: 938 } });
  const second = await browser.newPage({
    viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  });
  try {
    await Promise.all([first, second].map(page => page.goto('/plot/' + pairKey)));
    await first.getByTestId('pick-builder-a-btn').press('Enter');
    await expect(first.getByTestId('book-step')).toBeVisible();
    await expect(second.getByTestId('pick-builder-a-btn')).toContainText('Here now', { timeout: 6000 });
    await second.getByRole('button', { name: 'Mint', exact: true }).tap();
    await expect(first.getByText('Mint live')).toBeVisible();
    await second.reload();
    await expect(second.getByText('Ruby live')).toBeVisible();
    await expect(second.getByTestId('book-step')).toHaveText('Step 1 of 115');
  } finally {
    await first.context().close();
    await second.context().close();
  }
});

test('a phone retries the same invitation and recovers its seat after reconnecting', async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const created = await request.post('/api/plots', { data: { nickname: 'Aya' } });
  const { pairKey } = await created.json();
  let failure: 'room' | 'seat' | null = 'room';
  await page.route('**/api/plots/*', route => {
    const url = new URL(route.request().url());
    if (failure === 'room' || (failure === 'seat' && url.searchParams.has('slot'))) {
      return route.fulfill({ status: 503, body: 'Room temporarily unavailable' });
    }
    return route.continue();
  });
  await page.goto('/plot/' + pairKey);
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible({ timeout: 2500 });
  failure = null;
  await retry.press('Enter');
  await page.getByTestId('join-nickname-input').fill('Ben');
  await page.getByTestId('join-claim-btn').click();
  await expect(page.getByTestId('book-step')).toHaveText('Step 1 of 115');

  failure = 'seat';
  await page.reload();
  await expect(retry).toBeVisible({ timeout: 2500 });
  failure = null;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByTestId('book-step')).toHaveText('Step 1 of 115');
  await expect(page.getByText('Aya away')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/plot/' + pairKey);
});
