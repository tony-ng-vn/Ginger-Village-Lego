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

test('a one-use link restores a builder on another device without leaking into invitations', async ({ page, browser }) => {
  const invite = await inviteTony(page);
  const fresh = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
  try {
    await page.getByTestId('build-menu').click();
    await page.getByRole('button', { name: 'My builder key' }).click({ timeout: 2000 });
    await page.getByRole('button', { name: 'Make a private link' }).click();
    const link = await page.getByLabel('Your one-use link').inputValue();
    expect(link.startsWith(invite + '#key=')).toBe(true);
    const token = new URL(link).hash.slice(5);
    let leaked = false;
    fresh.on('request', r => { if (r.url().includes(token)) leaked = true; });
    await fresh.goto(link);
    await fresh.getByRole('button', { name: 'Use my key' }).tap();
    await expect(fresh.getByTestId('book-step')).toBeVisible();
    expect(fresh.url() === invite).toBe(true);
    expect(leaked).toBe(false);
    expect(await fresh.evaluate(t => [history.state, localStorage, sessionStorage, document.body.innerText]
      .some(item => JSON.stringify(item).includes(t)), token)).toBe(false);
    await fresh.getByTestId('build-menu').tap();
    await fresh.getByRole('button', { name: 'House invitation' }).tap();
    expect((await fresh.getByTestId('pair-link-input').inputValue()) === invite).toBe(true);
    await fresh.getByRole('button', { name: 'Close' }).tap();
    await fresh.getByTestId('build-menu').tap();
    await fresh.getByRole('button', { name: 'My builder key' }).tap();
    await fresh.getByRole('button', { name: 'Change builder' }).tap();
    await fresh.getByRole('button', { name: 'Forget me here' }).tap();
    await expect(fresh.getByTestId('join-nickname-input')).toBeVisible();
    await fresh.goto(link);
    await fresh.getByRole('button', { name: 'Use my key' }).tap();
    await expect(fresh.getByRole('alert')).toContainText(/already used|no longer works/);
    await fresh.getByRole('button', { name: 'Open invitation' }).tap();
    await expect(fresh.getByTestId('join-nickname-input')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('book-step')).toBeVisible();
  } finally {
    await fresh.context().close();
  }
});

test('a fresh visit can resume the latest paired book until this device signs out', async ({ page, browser }) => {
  const link = await inviteTony(page);
  const partner = await browser.newPage();
  try {
    await partner.goto(link);
    await partner.getByTestId('join-nickname-input').fill('Mai');
    await partner.getByTestId('join-claim-btn').click();
    await expect(page.getByText('Mai live')).toBeVisible();
    await page.getByTestId('pick-brick').click();
    await page.getByTestId('place-brick').click();
    await expect(page.getByTestId('waiting')).toBeVisible();
    await page.goto('/');
    await page.getByTestId('resume-house-btn').click({ timeout: 2300 });
    await expect(page.getByTestId('waiting')).toHaveText(/Mai/);
    expect(page.url() === link).toBe(true);
    await page.getByTestId('build-menu').click();
    await page.getByRole('button', { name: 'My builder key' }).click();
    await page.getByRole('button', { name: 'Change builder' }).click();
    await page.getByRole('button', { name: 'Forget me here' }).click();
    await expect(page.getByRole('status')).toContainText('Both builders');
    await page.goto('/');
    await expect(page.getByTestId('start-house-btn')).toBeVisible();
    await expect(page.getByTestId('resume-house-btn')).toHaveCount(0);
  } finally {
    await partner.context().close();
  }
});
