import { listenToTable } from './tableSounds';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { buildTogether } from './helpers';

if (process.env.GINGER_HOSTED === '1') {
  const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

  async function joinPair(request: APIRequestContext, left: Page, right: Page, direct: boolean) {
    const create = await request.post('/api/plots', { data: { nickname: 'Lena' } });
    const key = (await create.json()).pairKey;
    await request.post('/api/plots/' + key + '/claim', { data: { slot: 'B', nickname: 'Milo' } });
    await Promise.all([left, right].map(async (page, i) => {
      await page.addInitScript(enabled => {
        if (!enabled) {
          Object.defineProperty(window, 'RTCPeerConnection', { value: undefined });
          return;
        }
        // Observe the real connection without exposing a test switch in the game.
        const create = RTCPeerConnection.prototype.createDataChannel;
        RTCPeerConnection.prototype.createDataChannel = function (...args) {
          const channel = create.apply(this, args);
          Object.assign(window, { tableConnection: this, handChannel: channel });
          return channel;
        };
      }, direct);
      await page.goto('/plot/' + key);
      await page.getByTestId(i ? 'pick-builder-b-btn' : 'pick-builder-a-btn').tap();
      await page.getByTestId('pick-brick').waitFor();
    }));
    if (direct) {
      await left.waitForFunction(() => Reflect.get(window, 'handChannel')?.readyState === 'open',
        undefined, { timeout: 8000 });
    }
  }

  async function gesture(page: Page, kind: string) {
    await page.getByTestId('build-menu').tap();
    await page.getByRole('button', { name: 'Send ' + kind + ' emote' }).tap();
  }

  test('builders exchange gestures without a cursor while room requests are stalled', async ({ browser, request }) => {
    const left = await browser.newPage(phone);
    const right = await browser.newPage(phone);
    let unblock!: () => void;
    const wait = new Promise<void>(resolve => { unblock = resolve; });
    try {
      await joinPair(request, left, right, true);
      for (const page of [left, right]) {
        await page.route('**/sync', async route => { await wait; await route.continue(); });
      }
      await gesture(left, 'wave');
      await expect(right.getByText('Lena waves.', { exact: true })).toHaveCount(1, { timeout: 1500 });
      await gesture(right, 'heart');
      for (const page of [left, right]) {
        await expect(page.getByText('Milo sends a heart.', { exact: true })).toHaveCount(1, { timeout: 1500 });
        await expect(page.getByText('Lena waves.', { exact: true })).toHaveCount(1);
      }
      unblock();
      await expect(right.getByText('Lena waves.', { exact: true })).toHaveCount(0);
      await expect(left.getByText('Milo sends a heart.', { exact: true })).toHaveCount(0);
    } finally {
      unblock();
      await Promise.all([left.context().close(), right.context().close()]);
    }
  });

  test('a gesture reaches a partner while holding a piece without a direct link', async ({ browser, request }) => {
    const left = await browser.newPage(phone);
    const right = await browser.newPage({ ...phone, reducedMotion: 'reduce' });
    try {
      await joinPair(request, left, right, false);
      await left.getByTestId('pick-brick').tap();
      await expect(right.getByText('Lena', { exact: true })).toBeVisible();
      await gesture(left, 'cocoa');
      await expect(right.getByText('Lena offers cocoa.', { exact: true })).toHaveCount(1);
      await expect(right.getByText('Lena', { exact: true })).toBeVisible();
      await left.getByTestId('place-brick').tap();
      await right.getByTestId('pick-brick').tap();
      await right.getByTestId('place-brick').tap();
      await expect(left.getByTestId('book-step')).toHaveText('Step 2 of 115');
    } finally {
      await Promise.all([left.context().close(), right.context().close()]);
    }
  });

  test('the sugar grains appear on the same frame as the local press', async ({ browser, request }) => {
    const left = await browser.newPage(phone);
    const right = await browser.newPage(phone);
    try {
      await joinPair(request, left, right, false);
      await left.evaluate(() => {
        // The vibration is issued on the first frame when the brick is flush with the studs.
        let frame = 0;
        const tick = () => { frame++; requestAnimationFrame(tick); };
        tick();
        const seen = { pressed: -1, grains: -1 };
        Object.assign(window, { seen });
        Object.defineProperty(navigator, 'vibrate', { value: () => { seen.pressed = frame; return true; } });
        const gl = WebGL2RenderingContext.prototype;
        const draw = gl.drawArraysInstanced;
        gl.drawArraysInstanced = function (mode, first, count, instances) {
          // The contact effect is the only three-grain batch on the first page.
          if (instances === 3 && mode === this.TRIANGLES && seen.grains < 0) seen.grains = frame;
          draw.call(this, mode, first, count, instances);
        };
      });
      await left.getByTestId('pick-brick').tap();
      await left.getByTestId('place-brick').tap();
      await left.waitForFunction(() => Reflect.get(window, 'seen').grains >= 0, undefined, { timeout: 3000 });
      const seen = await left.evaluate(() => Reflect.get(window, 'seen'));
      expect(seen.pressed).toBeGreaterThan(0);
      expect(seen.grains).toEqual(seen.pressed);
    } finally {
      await Promise.all([left.context().close(), right.context().close()]);
    }
  });

  test('the two builders light the hearth only after the rug and fireplace land', async ({ browser, request }) => {
    const left = await browser.newPage(phone);
    const right = await browser.newPage({ ...phone, reducedMotion: 'reduce' });
    try {
      await joinPair(request, left, right, true);
      await buildTogether(left, right, 1, 16);
      for (const player of [left, right]) {
        await expect(player.getByTestId('book-step')).toHaveText('Step 17 of 115');
      }
      await right.getByTestId('pick-brick').tap();
      await right.getByTestId('place-brick').tap();
      await expect(right.getByTestId('waiting')).toBeVisible();
      await expect(left.getByText('The fire is lit.')).toHaveCount(0);
      await left.getByTestId('pick-brick').tap();
      await left.getByTestId('place-brick').tap();
      await Promise.all([left, right].map(async player => {
        await expect(player.getByTestId('book-step')).toHaveText('Step 18 of 115');
        await expect(player.getByText('The fire is lit.')).toBeVisible();
        await expect(player.getByTestId('pick-brick')).toBeEnabled();
      }));
      await buildTogether(left, right, 18, 18);
      await expect(right.getByTestId('book-step')).toHaveText('Step 19 of 115');
      await expect(right.getByText('The fire is lit.')).toHaveCount(0);
    } finally {
      await Promise.all([left.context().close(), right.context().close()]);
    }
  });

  test('boots sound on the snowy walk to the house and stay quiet in still mode', async ({ browser, request }) => {
    const left = await browser.newPage(phone);
    const right = await browser.newPage({ ...phone, reducedMotion: 'reduce' });
    const pages = [left, right];
    try {
      await joinPair(request, left, right, true);
      await Promise.all(pages.map(page => page.evaluate(listenToTable)));
      await left.getByTestId('pick-brick').tap();
      await expect.poll(() => left.evaluate(() => window.tableSounds.steps.length), { timeout: 2400 })
        .toBeGreaterThan(0);
      const { bricks, steps } = await left.evaluate(() => window.tableSounds);
      expect(bricks).toHaveLength(1);
      expect(steps[0]!.at).toBeGreaterThan(bricks[0]!.at);
      expect(steps[0]!.pan).toBeLessThan(0);
      await left.getByTestId('place-brick').tap();
      for (const p of pages) {
        await expect.poll(() => p.evaluate(() => window.tableSounds.bricks.length)).toBe(2);
      }
      expect(await right.evaluate(() => window.tableSounds.steps)).toEqual([]);
    } finally {
      await Promise.all(pages.map(p => p.context().close()));
    }
  });

  async function countClicks(page: Page) {
    await page.evaluate(() => {
      const start = AudioBufferSourceNode.prototype.start;
      let clicks = 0;
      AudioBufferSourceNode.prototype.start = function (...args) {
        document.body.dataset.clicks = String(++clicks);
        return start.apply(this, args);
      };
    });
  }

  test('two phones see pickups during a stalled room check and keep playing after the direct link closes', async ({ browser, request }) => {
    const left = await browser.newPage(phone);
    const right = await browser.newPage(phone);
    let unblock!: () => void;
    const wait = new Promise<void>(resolve => { unblock = resolve; });
    try {
      await joinPair(request, left, right, true);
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

  test('the partner sees a saved piece even if the placing phone is still waiting for its receipt', async ({ browser, request }) => {
    const left = await browser.newPage(phone);
    const right = await browser.newPage(phone);
    let confirm!: () => void;
    let unlock!: () => void;
    const saved = new Promise<void>(resolve => { confirm = resolve; });
    const delayed = new Promise<void>(resolve => { unlock = resolve; });
    try {
      await joinPair(request, left, right, true);
      await left.getByTestId('pick-brick').tap();
      await expect(right.getByText('Lena has a piece in hand.')).toBeVisible();
      await left.route('**/commands', async route => {
        const reply = await route.fetch();
        expect(reply.ok()).toBe(true);
        confirm();
        await delayed;
        await route.fulfill({ response: reply });
      });
      await left.route('**/sync', async route => {
        await delayed;
        await route.continue();
      });
      // Start just after an idle read, with the next one more than a second away.
      await right.waitForResponse(response => response.url().endsWith('/sync') &&
        !response.request().postDataJSON().heartbeat);
      await right.route('**/sync', async route => {
        await saved;
        await route.continue();
      });
      await left.getByTestId('place-brick').tap();
      await saved;
      await expect(right.getByText('Lena is ready.')).toBeVisible({ timeout: 700 });
      unlock();
      await expect(left.getByTestId('waiting')).toBeVisible();
      await right.getByTestId('pick-brick').tap();
      await right.getByTestId('place-brick').tap();
      for (const page of [left, right]) await expect(page.getByTestId('book-step')).toHaveText('Step 2 of 115');
    } finally {
      unlock();
      confirm();
      await Promise.all([left, right].map(page => page.unrouteAll({ behavior: 'wait' })));
      await Promise.all([left.context().close(), right.context().close()]);
    }
  });

  test('a phone sees the new placement while an older room read is stalled', async ({ browser, request }) => {
    const left = await browser.newPage(phone);
    const right = await browser.newPage(phone);
    let release!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    try {
      await joinPair(request, left, right, true);
      await left.getByTestId('pick-brick').tap();
      await expect(right.getByText('Lena has a piece in hand.')).toBeVisible();
      let waiting = true;
      await right.route('**/sync', async route => {
        if (waiting && !route.request().postDataJSON().heartbeat) {
          waiting = false;
          await blocked;
        }
        await route.continue();
      });
      await expect.poll(() => waiting, { timeout: 5000 }).toBe(false);
      await left.getByTestId('place-brick').tap();
      await expect(right.getByText('Lena is ready.')).toBeVisible({ timeout: 1050 });
    } finally {
      release();
      await Promise.all([left.context().close(), right.context().close()]);
    }
  });

  test('a phone losing its connection keeps the piece without saying the other player left', async ({ browser, request }) => {
    const left = await browser.newPage({ ...phone, viewport: { width: 320, height: 568 } });
    const right = await browser.newPage({ hasTouch: true });
    let placements = 0;
    try {
      await joinPair(request, left, right, false);
      left.on('request', r => { if (r.url().endsWith('/commands')) placements++; });
      await expect(left.getByText('Milo live')).toBeVisible();
      await left.getByTestId('pick-brick').tap();
      await expect(right.getByText('Lena', { exact: true })).toBeVisible();

      await left.context().setOffline(true);
      await expect(left.getByText('Reconnecting...')).toBeVisible({ timeout: 1500 });
      await expect(left.getByText('Milo away')).toHaveCount(0);
      await expect(left.getByText('Hold on')).toBeVisible();
      await left.getByTestId('place-brick').tap();
      await expect(left.locator('.toast-pill')).toHaveCount(0);
      await right.getByTestId('pick-brick').click();
      await right.getByTestId('place-brick').click();
      await expect(right.getByTestId('waiting')).toBeVisible();

      await left.context().setOffline(false);
      await expect(left.getByText('Milo live')).toBeVisible({ timeout: 2200 });
      await expect(left.getByText('Milo is ready.')).toBeVisible();
      await expect(left.getByText('Tap the glow')).toBeVisible();
      expect(placements).toBe(0);
      await left.getByTestId('place-brick').tap();
      for (const page of [left, right]) {
        await expect(page.getByTestId('book-step')).toHaveText('Step 2 of 115');
      }
      expect(placements).toBe(1);
    } finally {
      await Promise.all([left.context().close(), right.context().close()]);
    }
  });

  test('a lost reply to a saved brick gives one snap before the delayed room update', async ({ browser, request }) => {
    const left = await browser.newPage({ ...phone, reducedMotion: 'reduce' });
    const right = await browser.newPage({ hasTouch: true });
    let placements = 0;
    let release!: () => void;
    const delayed = new Promise<void>(resolve => { release = resolve; });
    try {
      await joinPair(request, left, right, false);
      await expect(left.getByText('Milo live')).toBeVisible();
      await left.getByTestId('pick-brick').tap();
      await expect(right.getByText('Lena', { exact: true })).toBeVisible();
      await countClicks(left);
      const firstRead = left.waitForRequest('**/sync');
      await left.route('**/sync', async route => { await delayed; await route.continue(); });
      await firstRead;
      await left.route('**/commands', async route => {
        placements++;
        const saved = await route.fetch();
        expect(saved.status()).toBe(200);
        await route.abort('failed');
      });
      await left.getByTestId('place-brick').tap();
      await expect(left.getByTestId('waiting')).toBeVisible({ timeout: 2400 });
      await expect(left.locator('.toast-pill')).toHaveCount(0);
      await expect(left.locator('body')).toHaveAttribute('data-clicks', '1', { timeout: 1200 });

      const updated = left.waitForResponse('**/sync');
      release();
      expect((await updated).ok()).toBe(true);
      await right.getByTestId('pick-brick').click();
      await expect(left.getByText('Milo', { exact: true })).toBeVisible();
      await right.getByTestId('place-brick').click();
      await expect(left.getByTestId('book-step')).toHaveText('Step 2 of 115');
      await expect(left.locator('body')).toHaveAttribute('data-clicks', '3', { timeout: 1800 });
      expect(placements).toBe(1);
    } finally {
      release();
      await Promise.all([left.context().close(), right.context().close()]);
    }
  });

  test('the first frame of each name is on the builder who picked up the piece', async ({ browser, request }) => {
    const left = await browser.newPage(phone);
    const right = await browser.newPage({ ...phone, reducedMotion: 'reduce' });
    const pages = [left, right];
    try {
      await joinPair(request, left, right, false);
      await expect(left.getByText('Milo live')).toBeVisible();
      // A later screenshot misses a name that flashes in the middle of the board.
      await Promise.all(pages.map(page => page.evaluate(() => {
        const observer = new MutationObserver(() => {
          const label = document.querySelector('.hand-name');
          const box = label?.getBoundingClientRect();
          if (!box?.width) return;
          document.body.dataset.firstNameX = String((box.left + box.width / 2) / innerWidth);
          observer.disconnect();
        });
        observer.observe(document.body, { childList: true, subtree: true });
      })));
      await Promise.all(pages.map(page => page.getByTestId('pick-brick').tap()));
      const firstX = await Promise.all(pages.map(async page => {
        await page.locator('body[data-first-name-x]').waitFor();
        return Number(await page.locator('body').getAttribute('data-first-name-x'));
      }));
      expect(firstX[0]).toBeGreaterThan(.6);
      expect(firstX[1]).toBeLessThan(.4);
    } finally {
      await Promise.all(pages.map(page => page.context().close()));
    }
  });

  for (const direct of [true, false]) {
    const mode = direct ? 'across a slow save' : 'without a direct connection';
    test('a tap starts one walk on both layouts and the snap stays together ' + mode, async ({ browser, request }) => {
      const laptop = await browser.newPage({ hasTouch: true, viewport: { width: 1280, height: 900 } });
      const mobile = await browser.newPage(phone);
      const pages = [laptop, mobile];
      try {
        if (direct) {
          // Deliver the save just before the canvas draws the last frame of the held brick.
          for (const page of pages) await page.addInitScript(() => {
            const read = Response.prototype.json;
            let release: (() => void) | undefined;
            function frame() {
              if (release) release();
              else requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
            Response.prototype.json = async function () {
              const body = await read.call(this);
              if (this.url.endsWith('/commands')) {
                Response.prototype.json = read;
                await new Promise<void>(done => { release = done; });
              }
              return body;
            };
          });
        } else {
          // The laptop's first placement lets it measure its clock before hearing the phone.
          await laptop.addInitScript(() => {
            const now = Date.now;
            Date.now = () => now() + 600;
          });
        }
        await joinPair(request, laptop, mobile, direct);
        for (const page of pages) {
          await page.evaluate(listenToTable);
          if (direct) {
            await page.route('**/commands', async route => {
              await new Promise(done => setTimeout(done, 300));
              await route.continue();
            });
          }
          await page.route('**/sync', async route => {
            const response = await route.fetch();
            await new Promise(done => setTimeout(done, 195));
            await route.fulfill({ response });
          });
        }
        for (const [i, player] of pages.entries()) {
          const partner = pages[1 - i]!;
          await player.getByTestId('loose-piece').tap();
          const name = partner.locator('.hand-name');
          await expect(name).toBeVisible();
          // Follow the hat across the transition from holding to walking.
          await name.evaluate(node => {
            const rect = () => node.getBoundingClientRect();
            let previous = rect();
            let jump = 0;
            function frame() {
              if (!node.isConnected) return;
              const next = rect();
              jump = Math.max(jump, Math.hypot(next.x - previous.x, next.y - previous.y));
              previous = next;
              requestAnimationFrame(frame);
            }
            Object.assign(window, { largestStep: () => jump / innerWidth });
            frame();
          });
          await player.getByTestId('place-brick').tap();
          const clicks = await Promise.all(pages.map(async page => {
            await page.waitForFunction(n => window.tableSounds.bricks.length >= n, 2 * (i + 1), { timeout: 3500 });
            return page.evaluate<number>(() => window.tableSounds.bricks.at(-1)!.at);
          }));
          expect.soft(await partner.evaluate(() => Reflect.get(window, 'largestStep')())).toBeLessThan(.14);
          expect.soft(Math.abs(clicks[0]! - clicks[1]!), 'snap for ' + (i ? 'phone' : 'laptop')).toBeLessThan(145);
        }
      } finally {
        await Promise.all(pages.map(p => p.unrouteAll({ behavior: 'wait' })));
        await Promise.all(pages.map(p => p.context().close()));
      }
    });
  }

  test('a laptop pickup stays by the boots on a phone until the finger moves', async ({ browser, request }) => {
    const left = await browser.newPage(phone);
    const right = await browser.newPage({ hasTouch: true, viewport: { width: 1280, height: 800 } });
    try {
      await joinPair(request, left, right, true);
      const piece = right.getByTestId('loose-piece');
      await expect(piece).toBeVisible();
      const box = (await piece.boundingBox())!;
      await right.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await right.mouse.down();
      const name = left.getByText('Milo', { exact: true });
      await expect(name).toHaveAttribute('data-grip', 'held', { timeout: 1400 });
      await right.mouse.move(box.x + box.width / 2 + 3, box.y + box.height / 2);
      await expect(name).toHaveAttribute('data-grip', 'held');
      await right.mouse.move(620, 380, { steps: 6 });
      await expect(name).toHaveAttribute('data-grip', 'drag');
      await right.mouse.up();
      await expect(name).toHaveAttribute('data-grip', 'held');
      await expect(left.getByTestId('book-step')).toHaveText('Step 1 of 115');
    } finally {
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

  test('the previous pair lands during the next pickup even with rapid taps', async ({ browser, request }) => {
    const pages = await Promise.all([browser.newPage(phone), browser.newPage(phone)]);
    try {
      const [left, right] = pages;
      await joinPair(request, left!, right!, true);
      const together = (id: string) => Promise.all(pages.map(p => p.getByTestId(id).tap()));
      await together('pick-brick');
      await Promise.all(pages.map(page => page.evaluate(() => {
        const start = AudioBufferSourceNode.prototype.start;
        const snaps: number[] = [];
        Object.assign(window, { snaps });
        AudioBufferSourceNode.prototype.start = function (...args) {
          if ((args[1] ?? 0) >= .56) snaps.push(performance.now());
          return start.apply(this, args);
        };
      })));
      await together('place-brick');
      await Promise.all(pages.map(p => expect(p.getByTestId('book-step')).toHaveText('Step 2 of 115')));
      const picked = await Promise.all(pages.map(p => p.evaluate(() => performance.now())));
      await together('pick-brick');
      for (const [index, page] of pages.entries()) {
        await expect(page.getByTestId('place-brick')).toBeVisible();
        await page.waitForFunction(() => Reflect.get(window, 'snaps').length >= 2);
        const times: number[] = await page.evaluate(() => Reflect.get(window, 'snaps'));
        expect(times).toHaveLength(2);
        // The old pair should click before the new pair leaves the snow.
        expect(Math.max(...times) - picked[index]!).toBeLessThan(440);
      }
    } finally {
      await Promise.all(pages.map(p => p.context().close()));
    }
  });

  test('both seats hear a single pickup and snap on the side of the moving brick', async ({ browser, request }) => {
    const left = await browser.newPage(phone);
    const right = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true });
    const pages = [left, right];
    try {
      for (const page of pages) await page.addInitScript(listenToTable);
      await joinPair(request, left, right, true);
      const expected: number[] = [];
      for (const page of pages) {
        for (const id of ['loose-piece', 'place-brick']) {
          const piece = page.getByTestId(id);
          await expect(piece).toBeVisible();
          const side = await piece.evaluate(el => {
            const rect = el.getBoundingClientRect();
            return Math.sign(rect.left + rect.width / 2 - innerWidth / 2);
          });
          expected.push(side);
          if (page === left) await piece.tap();
          else await piece.click();
          for (const viewer of pages) {
            await expect.poll(() => viewer.evaluate(() => window.tableSounds.bricks.map(cue => Math.sign(cue.pan))),
              { timeout: 3000 }).toEqual(expected);
          }
        }
      }
    } finally {
      await Promise.all(pages.map(page => page.context().close()));
    }
  });

  test('an interrupted phone skips missed sounds and plays the next real pickup', async ({ browser, request }) => {
    const left = await browser.newPage({ ...phone, reducedMotion: 'reduce' });
    const right = await browser.newPage({ ...phone, reducedMotion: 'reduce' });
    try {
      await Promise.all([left, right].map(page => page.addInitScript(() => {
        const NativeContext = AudioContext;
        window.AudioContext = class extends NativeContext {
          constructor(options?: AudioContextOptions) {
            super(options);
            Object.assign(window, { speakers: this });
          }
        };
        const takes: number[] = [];
        Object.assign(window, { takes });
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          const key = this.context.state === 'running' ? 'heard' : 'queued';
          document.body.dataset[key] = String(Number(document.body.dataset[key] ?? 0) + 1);
          takes.push(args[1] ?? 0);
          return start.apply(this, args);
        };
      })));
      await joinPair(request, left, right, true);
      // Simulate the browser refusing to resume audio until the next touch.
      await left.evaluate(async () => {
        const ctx: AudioContext = Reflect.get(window, 'speakers');
        await ctx.suspend();
        ctx.resume = async () => {};
      });
      await right.getByTestId('pick-brick').tap();
      await expect(left.getByText('Milo', { exact: true })).toBeVisible();
      await right.getByTestId('place-brick').tap();
      await expect(left.getByText('Milo is ready.')).toBeVisible();
      await left.evaluate(() => new Promise<void>(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await expect(left.locator('body')).not.toHaveAttribute('data-queued', /.+/, { timeout: 500 });
      await left.evaluate(() => Reflect.deleteProperty(Reflect.get(window, 'speakers'), 'resume'));
      await left.getByTestId('pick-brick').tap();
      await expect(left.locator('body')).toHaveAttribute('data-heard', '1', { timeout: 1500 });
      await expect(left.locator('body')).not.toHaveAttribute('data-queued', /.+/);
      await expect(right.locator('body')).toHaveAttribute('data-heard', '3');
      await left.getByTestId('place-brick').tap();
      await expect(right.locator('body')).toHaveAttribute('data-heard', '4');
      await expect(left.locator('body')).toHaveAttribute('data-heard', '2');
      // Muting or missing earlier moves must not change which recording locks this piece.
      const pair = await Promise.all([left, right].map(page =>
        page.evaluate(() => Reflect.get(window, 'takes').slice(-2))));
      expect(pair[0]).toEqual(pair[1]);
    } finally {
      await Promise.all([left.context().close(), right.context().close()]);
    }
  });

  test('a phone catches up with the laptop and hears only the last pair of snaps', async ({ browser, request }) => {
    const left = await browser.newPage({ ...phone, reducedMotion: 'reduce' });
    const right = await browser.newPage(phone);
    const laptop = await browser.newPage();
    try {
      await joinPair(request, left, right, false);
      await switchApps(left, true);
      // Block standalone receipts on both devices using this seat.
      for (const page of [left, laptop]) {
        await page.route('**/ack-replay', route => route.abort('failed'));
      }
      await laptop.goto(left.url());
      await laptop.getByTestId('pick-builder-a-btn').click();
      await buildTogether(laptop, right, 1, 4);
      await expect(right.getByTestId('book-step')).toHaveText('Step 5 of 115');
      await laptop.close();

      await countClicks(left);
      await switchApps(left, false);
      await expect(left.getByTestId('book-step')).toHaveText('Step 5 of 115');
      // Reduced motion seats every arriving piece in the same frame.
      await expect(left.locator('body')).toHaveAttribute('data-clicks', '2', { timeout: 2000 });
      await buildTogether(left, right, 5, 5);
      await expect(left.getByTestId('book-step')).toHaveText('Step 6 of 115');
      const key = new URL(left.url()).pathname.split('/').pop();
      const saved = await request.get('/api/plots/' + key + '?slot=A');
      const { plot } = await saved.json();
      expect(plot.builders.A.lastSeenSeq).toBeGreaterThanOrEqual(8);
      expect(plot.unseenReplayEvents.every((event: { seq: number }) => event.seq > 8)).toBe(true);
    } finally {
      await Promise.all([left, right, laptop].map(page => page.context().close()));
    }
  });

  for (const direct of [true, false]) {
    test('a phone switches apps with a brick in hand ' + (direct ? 'on a direct connection' : 'over room requests'),
      async ({ browser, request }) => {
        const left = await browser.newPage(phone);
        const right = await browser.newPage(phone);
        try {
          await joinPair(request, left, right, direct);
          const friend = right.getByText('Lena', { exact: true });
          await left.getByTestId('pick-brick').tap();
          await expect(friend).toBeVisible();
          await switchApps(left, true);
          await expect(right.getByText('Lena away')).toBeVisible({ timeout: 1600 });
          await expect(friend).toBeHidden();
          await right.getByTestId('loose-piece').tap();
          await switchApps(left, false);
          await expect(friend).toBeVisible({ timeout: 1800 });
          await expect(left.getByText('Milo', { exact: true })).toBeVisible({ timeout: 1800 });
          await Promise.all([left, right].map(page => page.getByTestId('place-brick').tap()));
          await Promise.all([left, right].map(page =>
            expect(page.getByTestId('book-step')).toHaveText('Step 2 of 115')));
        } finally {
          await Promise.all([left.context().close(), right.context().close()]);
        }
      });
  }
}
