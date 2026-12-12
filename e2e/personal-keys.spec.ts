import { expect, test, type Page } from '@playwright/test';

async function inviteTony(page: Page) {
  await page.goto('/');
  await page.getByTestId('start-house-btn').click();
  await page.getByTestId('create-nickname-input').fill('Tony');
  await page.getByTestId('create-plot-submit').click();
  const link = await page.getByTestId('pair-link-input').inputValue();
  await page.getByRole('button', { name: 'Close' }).click();
  return link;
}

test('an invitation opens a new seat and each device remembers its own builder', async ({ page, browser }) => {
  const link = await inviteTony(page);
  const partner = await browser.newPage({
    viewport: { width: 360, height: 720 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  });
  try {
    await partner.goto(link);
    await expect(partner.getByTestId('join-nickname-input')).toBeVisible();
    await expect(partner.getByTestId('resume-slot-a-btn')).toHaveCount(0, { timeout: 1000 });
    await partner.getByTestId('join-nickname-input').fill('Mai');
    await partner.getByTestId('join-claim-btn').tap();
    await expect(page.getByText('Mai live')).toBeVisible();
    await expect(partner.getByText('Tony live')).toBeVisible();
    await page.getByTestId('pick-brick').click();
    await page.getByTestId('place-brick').click();
    await expect(page.getByTestId('waiting')).toBeVisible();
    for (const player of [page, partner]) {
      await player.getByTestId('build-menu').click();
      await player.getByRole('button', { name: 'Back to clearing' }).click();
      await expect(player.getByTestId('clearing')).toBeVisible();
      await player.evaluate(() => localStorage.clear());
    }
    await Promise.all([page.goto(link), partner.goto(link)]);
    await expect(page.getByTestId('waiting')).toHaveText(/Mai/);
    await expect(partner.getByText('Tony live')).toBeVisible();
    await expect(partner.getByTestId('pick-brick')).toBeVisible();
    await partner.getByTestId('pick-brick').tap();
    await partner.getByTestId('place-brick').tap();
    for (const player of [page, partner]) await expect(player.getByTestId('book-step')).toHaveText('Step 2 of 115');
  } finally {
    await partner.context().close();
  }
});

test('a lost join response preserves a private seat and the invitation alone cannot open either builder', async ({ page, browser, request }) => {
  const link = await inviteTony(page);
  const guest = await browser.newPage();
  const other = await browser.newPage();
  try {
    let claims = 0;
    await guest.route('**/claim', async route => {
      claims++;
      const saved = await route.fetch();
      expect(saved.status()).toBe(200);
      await route.abort('failed');
    });
    await guest.goto(link);
    await guest.getByTestId('join-nickname-input').fill('Mai');
    await guest.getByTestId('join-claim-btn').click();
    await expect(guest.getByText('Tony live')).toBeVisible();
    expect(claims).toBe(1);
    const path = '/api' + new URL(link).pathname.replace('/plot/', '/plots/');
    for (const seat of ['A', 'B']) {
      expect((await request.get(path + '?slot=' + seat)).status()).toBe(403);
    }
    await other.goto(link);
    await expect(other.getByRole('status')).toContainText('Both builders');
    await expect(other.getByTestId('pick-builder-a-btn')).toHaveCount(0);
    await expect(other.getByTestId('pick-builder-b-btn')).toHaveCount(0);
    await other.getByRole('button', { name: 'Back to clearing' }).click();
    await expect(other.getByTestId('start-house-btn')).toBeVisible();
    if (!process.env.GINGER_HOSTED) {
      const rejected = await guest.evaluate(url => new Promise<boolean>((resolve, reject) => {
        const socket = new WebSocket('ws://' + location.host + url + '/ws?slot=B');
        socket.onmessage = ({ data }) => {
          const result = JSON.parse(data);
          if (result.type === 'snapshot') {
            if (result.plot.viewerSlot === 'A') resolve(false);
            else socket.send(JSON.stringify({ type: 'hello', slot: 'A' }));
          } else if (result.type === 'error') {
            socket.close();
            resolve(result.code === 'UNAUTHORIZED');
          }
        };
        socket.onerror = () => reject(new Error('Could not open the second builder socket.'));
      }), path);
      expect(rejected).toBe(true);
    }
  } finally {
    await guest.context().close();
    await other.context().close();
  }
});

test('leaving a mistaken seat in an older house offers a fresh name without losing the house', async ({ page, request }) => {
  const created = await request.post('/api/plots', { data: { nickname: 'Tony' } });
  const { pairKey, plot } = await created.json();
  await page.addInitScript(id => {
    if (!localStorage.getItem('seen')) {
      localStorage.setItem('gingerbread:slot:' + id, JSON.stringify({ plotId: id, slot: 'A' }));
      localStorage.setItem('seen', 'true');
    }
  }, plot.plotId);
  await page.goto('/plot/' + pairKey);
  await page.getByTestId('build-menu').click();
  await page.getByRole('button', { name: 'Change builder' }).click({ timeout: 2000 });
  await page.getByTestId('join-nickname-input').fill('Mai');
  await page.getByTestId('join-claim-btn').click();
  await expect(page.getByText('Tony away')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Tony away')).toBeVisible();
  const room = await request.get('/api/plots/' + pairKey);
  expect((await room.json()).builders).toMatchObject({ A: { nickname: 'Tony' }, B: { nickname: 'Mai' } });
});
