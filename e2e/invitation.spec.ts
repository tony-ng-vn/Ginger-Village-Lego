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

test('a broken invitation gives a way back without exposing the key', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByTestId('start-house-btn')).toBeVisible();
  // A messaging app can cut a link in the middle of an escape sequence.
  await page.evaluate(() => {
    history.pushState({}, '', '/plot/incomplete%');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  const back = page.getByRole('button', { name: 'Back to clearing' });
  expect(errors).toEqual([]);
  await expect(back).toBeVisible({ timeout: 2500 });
  await back.click();
  await expect(page.getByTestId('start-house-btn')).toBeVisible();

  await page.goto('/plot/unknown-invitation-key');
  await expect(back).toBeVisible();
  await expect(page.getByRole('status')).toContainText('full invitation');
  await expect(page.getByText('unknown-invitation-key')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
});

test('a stalled invitation can be retried without waiting for the old request', async ({ page, request }) => {
  const created = await request.post('/api/plots', { data: { nickname: 'Aya' } });
  const { pairKey } = await created.json();
  await page.clock.install();
  await page.route('**/api/plots/*', () => {});
  await page.goto('/plot/' + pairKey);
  await expect(page.getByRole('status')).toHaveText('Opening your house...');
  await page.clock.fastForward(15_000);
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible({ timeout: 1500 });
  await page.unroute('**/api/plots/*');
  await retry.click();
  await expect(page.getByTestId('join-nickname-input')).toBeVisible();
});

test('a lost join confirmation restores the requested seat without submitting twice', async ({ page, request }) => {
  const created = await request.post('/api/plots', { data: { nickname: 'Pip' } });
  const { pairKey } = await created.json();
  let claims = 0;
  await page.route('**/claim', async route => {
    claims++;
    const saved = await route.fetch();
    expect(saved.status()).toBe(200);
    await route.abort('failed');
  });
  await page.goto('/plot/' + pairKey);
  await page.getByTestId('join-nickname-input').fill('Ren');
  await page.getByTestId('join-claim-btn').click();
  await expect(page.getByTestId('book-step')).toBeVisible({ timeout: 3500 });
  await page.reload();
  await expect(page.getByText('Pip away')).toBeVisible();
  expect(claims).toBe(1);
});

test('a competing claim still asks who is playing, even when names match', async ({ page, request }) => {
  const created = await request.post('/api/plots', { data: { nickname: 'Lou' } });
  const { pairKey } = await created.json();
  await page.route('**/claim', async route => {
    const other = await request.post(route.request().url(), { data: { slot: 'B', nickname: 'Ari' } });
    expect(other.status()).toBe(200);
    await route.continue();
  });
  await page.goto('/plot/' + pairKey);
  await page.getByTestId('join-nickname-input').fill('Ari');
  await page.getByTestId('join-claim-btn').click();
  await expect(page.getByTestId('pick-builder-b-btn')).toHaveText('Ari', { timeout: 3000 });
  await expect(page.getByTestId('book-step')).toHaveCount(0);
});

test('a creator can share the new house without storage or a second room read', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage disabled', 'SecurityError'); },
    });
  });
  let extraReads = 0;
  await page.route('**/api/plots/*', route => {
    if (route.request().method() !== 'GET') return route.continue();
    extraReads++;
    return route.fulfill({ status: 503 });
  });
  await page.goto('/');
  await page.getByTestId('start-house-btn').click();
  await page.getByTestId('create-nickname-input').fill('Jun');
  await page.getByTestId('create-plot-submit').click();
  const invite = page.getByTestId('pair-link-input');
  await expect(invite).toBeVisible({ timeout: 3500 });
  expect(await invite.inputValue()).toBe(page.url());
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByTestId('pick-brick').click();
  await page.getByTestId('place-brick').click();
  await expect(page.getByTestId('waiting')).toBeVisible();
  expect(extraReads).toBe(0);
});

test('a blocked clipboard selects the invitation and never falsely reports a copy', async ({ page }) => {
  await page.addInitScript(() => {
    let blocked = true;
    Object.defineProperty(navigator, 'clipboard', { value: {
      async writeText(text: string) {
        if (blocked) {
          blocked = false;
          throw new DOMException('Clipboard unavailable', 'NotAllowedError');
        }
        Reflect.set(window, 'copiedLink', text);
      },
    } });
    document.execCommand = () => false;
  });
  await page.goto('/');
  await page.getByTestId('start-house-btn').click();
  await page.getByTestId('create-nickname-input').fill('Sky');
  await page.getByTestId('create-plot-submit').click();
  const copy = page.getByTestId('pair-link-copy-btn');
  const link = page.getByTestId('pair-link-input');
  await copy.click();
  await expect(page.getByRole('dialog')).toContainText('Copy the selected link', { timeout: 1800 });
  await expect(copy).toHaveText('Copy invitation');
  await expect(link).toBeFocused();
  expect(await link.evaluate((el: HTMLInputElement) =>
    el.selectionStart === 0 && el.selectionEnd === el.value.length)).toBe(true);
  await copy.click();
  await expect(copy).toHaveText('Copied');
  expect(await page.evaluate(() => Reflect.get(window, 'copiedLink') === location.href)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('pick-brick')).toBeFocused();
});
