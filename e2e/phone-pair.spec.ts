import { expect, test, type Page } from '@playwright/test';

if (process.env.GINGER_HOSTED === '1') {
  test('two phones see pickups during a stalled room check and keep playing after the direct link closes', async ({ browser, request }) => {
    const create = await request.post('/api/plots', { data: { nickname: 'Lena' } });
    const path = '/plot/' + (await create.json()).pairKey;
    await request.post('/api' + path.replace('/plot/', '/plots/') + '/claim', {
      data: { slot: 'B', nickname: 'Milo' },
    });
    const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
    const left = await browser.newPage(phone);
    const right = await browser.newPage(phone);
    let unblock!: () => void;
    const wait = new Promise<void>(resolve => { unblock = resolve; });
    try {
      await Promise.all([left, right].map(async (page, i) => {
        // Observe the real browser connection without exposing a test switch in the game.
        await page.addInitScript(() => {
          const create = RTCPeerConnection.prototype.createDataChannel;
          RTCPeerConnection.prototype.createDataChannel = function (...args) {
            Object.assign(window, { tableConnection: this });
            return create.apply(this, args);
          };
        });
        await page.goto(path);
        await page.getByTestId(i ? 'pick-builder-b-btn' : 'pick-builder-a-btn').tap();
        await page.getByTestId('pick-brick').waitFor();
      }));
      await left.waitForFunction(() => Reflect.get(window, 'tableConnection')?.connectionState === 'connected',
        undefined, { timeout: 8000 });
      for (const page of [left, right]) {
        await page.route('**/sync', async route => { await wait; await route.continue(); });
      }
      await left.getByTestId('pick-brick').tap();
      await expect(right.getByText('Lena', { exact: true })).toBeVisible({ timeout: 1500 });
      await right.getByTestId('pick-brick').tap();
      await expect(left.getByText('Milo', { exact: true })).toBeVisible({ timeout: 1500 });
      await left.evaluate(() => Reflect.get(window, 'tableConnection').close());
      unblock();
      await left.getByTestId('place-brick').tap();
      await right.getByTestId('place-brick').tap();
      for (const page of [left, right]) {
        await expect(page.getByTestId('book-step')).toHaveText('Step 2 of 115');
      }
      await left.getByTestId('pick-brick').tap();
      await expect(right.getByText('Lena', { exact: true })).toBeVisible();
    } finally {
      unblock();
      await Promise.all([left.context().close(), right.context().close()]);
    }
  });

  // Emulate the browser lifecycle, keeping the real room and data channel in use.
  async function switchApps(page: Page, hidden: boolean) {
    await page.evaluate(paused => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: paused });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  }

  for (const direct of [true, false]) {
    test('a phone switches apps with a brick in hand ' + (direct ? 'on a direct connection' : 'over room requests'),
      async ({ browser, request }) => {
        const create = await request.post('/api/plots', { data: { nickname: 'Rosie' } });
        const key = (await create.json()).pairKey;
        await request.post('/api/plots/' + key + '/claim', { data: { slot: 'B', nickname: 'Kit' } });
        const phone = { viewport: { width: 360, height: 716 }, isMobile: true, hasTouch: true };
        const left = await browser.newPage(phone);
        const right = await browser.newPage(phone);
        try {
          await Promise.all([left, right].map(async (page, i) => {
            await page.addInitScript(enabled => {
              if (!enabled) {
                Object.defineProperty(window, 'RTCPeerConnection', { value: undefined });
                return;
              }
              const open = RTCPeerConnection.prototype.createDataChannel;
              RTCPeerConnection.prototype.createDataChannel = function (...args) {
                const channel = open.apply(this, args);
                channel.addEventListener('open', () => Reflect.set(window, 'directHand', true));
                return channel;
              };
            }, direct);
            await page.goto('/plot/' + key);
            await page.getByTestId(i ? 'pick-builder-b-btn' : 'pick-builder-a-btn').tap();
            if (direct && !i) await page.waitForFunction(() => Reflect.get(window, 'directHand'), undefined, { timeout: 8000 });
          }));
          const friend = right.getByText('Rosie', { exact: true });
          await left.getByTestId('pick-brick').tap();
          await expect(friend).toBeVisible();
          await switchApps(left, true);
          await expect(right.getByText('Rosie away')).toBeVisible({ timeout: 1600 });
          await expect(friend).toBeHidden();
          await right.getByTestId('loose-piece').tap();
          await switchApps(left, false);
          await expect(friend).toBeVisible({ timeout: 1800 });
          await expect(left.getByText('Kit', { exact: true })).toBeVisible({ timeout: 1800 });
          await Promise.all([left, right].map(page => page.getByTestId('place-brick').tap()));
          await Promise.all([left, right].map(page =>
            expect(page.getByTestId('book-step')).toHaveText('Step 2 of 115')));
        } finally {
          await Promise.all([left.context().close(), right.context().close()]);
        }
      });
  }
}
