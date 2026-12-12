import { expect, test } from '@playwright/test';

test('a slow save lets the partner see the walk and a rejected placement leaves the brick in hand', async ({ browser, request }) => {
  const create = await request.post('/api/plots', { data: { nickname: 'Ruby' } });
  const { pairKey } = await create.json();
  await request.post('/api/plots/' + pairKey + '/claim', { data: { slot: 'B', nickname: 'Mint' } });
  const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
  const left = await browser.newPage(phone);
  const right = await browser.newPage(phone);
  let release!: () => void;
  const delay = new Promise<void>(resolve => { release = resolve; });
  try {
    await Promise.all([left, right].map(async (page, index) => {
      await page.goto('/plot/' + pairKey);
      await page.getByTestId(index ? 'pick-builder-b-btn' : 'pick-builder-a-btn').tap();
    }));
    await expect(left.getByText('Mint live')).toBeVisible();
    await left.route('**/commands', async route => {
      await delay;
      await route.fulfill({ status: 409, json: { error: { message: 'Try that brick again.' } } });
    }, { times: 1 });
    await left.getByTestId('loose-piece').tap();
    const name = right.getByText('Ruby', { exact: true });
    await expect(name).toHaveAttribute('data-grip', 'held');
    const height = async () => (await name.boundingBox())!.y;
    // On the first page the open studs are on the far side of the table.
    await left.getByTestId('place-brick').tap();
    await expect.poll(height, { timeout: 3000 }).toBeLessThan(286);
    await expect(left.getByTestId('waiting')).toHaveCount(0);
    await expect(right.getByTestId('book-step')).toHaveText('Step 1 of 115');
    release();
    await expect(left.getByText('Try that brick again.')).toBeVisible();
    await expect.poll(height).toBeGreaterThan(320);
    await left.getByTestId('place-brick').tap();
    await expect(left.getByTestId('waiting')).toBeVisible();
    await expect(name).toHaveCount(0);
    await expect(right.getByTestId('pick-brick')).toBeEnabled();
  } finally {
    release();
    await Promise.all([left.context().close(), right.context().close()]);
  }
});

test('a stalled placement leaves one piece to retry in the book', async ({ page, request }) => {
  const created = await request.post('/api/plots', { data: { nickname: 'Ivy' } });
  const { pairKey } = await created.json();
  await page.clock.install();
  await page.goto('/plot/' + pairKey);
  await page.getByTestId('join-nickname-input').fill('Bear');
  await page.getByTestId('join-claim-btn').click();
  await page.getByTestId('pick-brick').click();
  let attempts = 0;
  await page.route('**/commands', route => {
    if (++attempts > 1) return route.continue();
  });
  const sent = page.waitForRequest('**/commands');
  const spot = page.getByTestId('place-brick');
  await spot.click();
  expect('authorization' in (await sent).headers()).toBe(false);
  await page.clock.fastForward(1100);
  await expect.soft(page.getByText('Checking...')).toBeVisible({ timeout: 1200 });
  await spot.click();
  await page.clock.fastForward(6500);
  await expect(page.getByText('Tap again')).toBeVisible({ timeout: 2400 });
  await expect(page.locator('.toast-pill')).toHaveCount(0);
  expect(attempts).toBe(1);
  await spot.click();
  await expect(page.getByTestId('waiting')).toBeVisible();
  await expect(page.getByText('Tap again')).toHaveCount(0);
  expect(attempts).toBe(2);
});

test('a late brick receipt keeps the title the other builder just saved', async ({ page, request }) => {
  const create = await request.post('/api/plots', { data: { nickname: 'Ruby' } });
  const { pairKey } = await create.json();
  const room = '/api/plots/' + pairKey;
  await request.post(room + '/claim', { data: { slot: 'B', nickname: 'Mint' } });
  await page.goto('/plot/' + pairKey);
  await page.getByTestId('pick-builder-a-btn').click();
  const title = page.getByText('Mint Cottage', { exact: true });
  await page.route('**/commands', async route => {
    const saved = await route.fetch();
    expect(saved.ok()).toBe(true);
    const rename = await request.post(room + '/publish', { data: {
      slot: 'B', title: 'Mint Cottage', isPublished: false,
    } });
    expect(rename.ok()).toBe(true);
    await expect(title).toBeVisible({ timeout: 3000 });
    await route.fulfill({ response: saved });
  });
  await page.getByTestId('pick-brick').click();
  const receipt = page.waitForResponse('**/commands');
  await page.getByTestId('place-brick').click();
  await (await receipt).finished();
  await page.getByTestId('waiting').waitFor();
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  await expect(title).toBeVisible({ timeout: 500 });
});
