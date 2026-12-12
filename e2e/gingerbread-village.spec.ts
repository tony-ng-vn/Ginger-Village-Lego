import { listenToTable } from './tableSounds';
import { expect, test } from '@playwright/test';
import {
  assertWebGLCanvasRendered,
  attachErrorCollectors,
  placePiece,
  buildTogether,
  openMenu,
  createFestivePostcardPng,
} from './helpers';

test.describe('Gingerbread Village End-to-End Journeys', () => {
  test('1a. Snowy Village Smoke Desktop (1440x900)', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = attachErrorCollectors(page);

    const housesResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/api/village/houses') && res.request().method() === 'GET',
    );
    await page.goto('/village');
    const housesRes = await housesResponsePromise;
    expect(housesRes.status()).toBe(200);

    await expect(page.getByTestId('village-landing')).toBeVisible();
    await assertWebGLCanvasRendered(page);

    // Seeded sample House visible and navigable
    const initialTitle = await page.getByTestId('focused-house-title').textContent();
    expect(initialTitle?.trim().length).toBeGreaterThan(0);

    // Toggle Day -> Cozy Night -> Day
    const dayNightBtn = page.getByTestId('day-night-toggle');
    await expect(dayNightBtn).toContainText('Cozy Night');
    await dayNightBtn.click();
    await expect(dayNightBtn).toContainText('Day');

    // Ring Doorbell reaction -> 200 response + incremented count
    const doorbellBefore = Number((await page.getByTestId('doorbell-count').textContent()) ?? '0');
    const doorbellResPromise = page.waitForResponse(
      (res) => res.url().includes('/reactions') && res.request().method() === 'POST',
    );
    await page.getByTestId('doorbell-btn').click();
    const doorbellRes = await doorbellResPromise;
    expect(doorbellRes.status()).toBe(200);
    await expect(page.getByTestId('doorbell-count')).toHaveText(String(doorbellBefore + 1));

    // Wait for reaction cooldown (350ms) then trigger Snow Sparkles
    await page.waitForTimeout(450);
    const sparklesBefore = Number((await page.getByTestId('sparkles-count').textContent()) ?? '0');
    const sparklesResPromise = page.waitForResponse(
      (res) => res.url().includes('/reactions') && res.request().method() === 'POST',
    );
    await page.getByTestId('snow-sparkles-btn').click();
    const sparklesRes = await sparklesResPromise;
    expect(sparklesRes.status()).toBe(200);
    await expect(page.getByTestId('sparkles-count')).toHaveText(String(sparklesBefore + 1));

    // Navigate to next sample House
    await page.getByTestId('next-house-btn').click();
    await expect(page.getByTestId('focused-house-title')).not.toHaveText(initialTitle!);

    errors.assertClean();
    await context.close();
  });

  test('1b. Snowy Village Smoke Mobile (390x844)', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    const errors = attachErrorCollectors(page);

    await page.goto('/village');
    await expect(page.getByTestId('village-landing')).toBeVisible();
    await assertWebGLCanvasRendered(page);

    // Confirm zero horizontal overflow
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);

    // Confirm primary touch targets meet >= 44px height on mobile
    for (const testId of [
      'day-night-toggle',
      'doorbell-btn',
      'snow-sparkles-btn',
      'start-house-btn',
    ]) {
      const box = await page.getByTestId(testId).boundingBox();
      expect(box, `Missing mobile button ${testId}`).not.toBeNull();
      expect(box!.height, `Touch target too short for ${testId}`).toBeGreaterThanOrEqual(44);
      expect(box!.x + box!.width, `Button ${testId} overflows viewport`).toBeLessThanOrEqual(391);
    }

    // Trigger Day/Night and Doorbell on mobile
    await page.getByTestId('day-night-toggle').tap();
    await expect(page.getByTestId('day-night-toggle')).toContainText('Day');

    const doorbellResPromise = page.waitForResponse(
      (res) => res.url().includes('/reactions') && res.request().method() === 'POST',
    );
    await page.getByTestId('doorbell-btn').tap();
    expect((await doorbellResPromise).status()).toBe(200);

    errors.assertClean();
    await context.close();
  });

  test('2. A phone opens on an empty lot and needs a second builder', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    const errors = attachErrorCollectors(page);
    await page.goto('/demo');
    await expect(page.getByTestId('clearing')).toBeVisible();
    await expect(page.getByRole('button')).toHaveCount(1);
    await assertWebGLCanvasRendered(page);
    await page.getByTestId('start-house-btn').tap();
    await page.getByTestId('create-nickname-input').fill('Jules');
    await page.getByTestId('create-plot-submit').tap();
    await page.getByRole('button', { name: 'Close' }).tap();
    await expect(page.getByTestId('place-brick')).toHaveCount(0);
    await expect(page.getByTestId('snap-next-target-btn')).toHaveCount(0);
    await page.getByTestId('pick-brick').tap();
    const spot = page.getByTestId('place-brick');
    await expect(spot).toBeVisible();
    await page.touchscreen.tap(40, 150);
    await expect(spot).toBeVisible();
    await spot.tap();
    await expect(page.getByTestId('waiting')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('waiting')).toBeVisible();
    await expect(page.getByTestId('pick-brick')).toHaveCount(0);
    await expect(page.getByTestId('kit-switcher')).toHaveCount(0);
    await expect(page.getByTestId('book-step')).toHaveText('Step 1 of 115');
    errors.assertClean();
    await context.close();
  });

  test('An invitation connects a touch browser and a laptop through a reload', async ({ browser }) => {
    const host = await browser.newPage();
    const guest = await browser.newPage({
      isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
    });
    try {
      await host.goto('/');
      await host.getByTestId('start-house-btn').click();
      await host.getByTestId('create-nickname-input').fill('Sam');
      await host.getByTestId('create-plot-submit').click();
      const invitation = await host.getByTestId('pair-link-input').inputValue();
      await host.getByRole('button', { name: 'Close' }).click();
      await guest.goto(invitation);
      await guest.getByTestId('join-nickname-input').fill('Bea');
      await guest.getByTestId('join-claim-btn').tap();
      await expect(host.getByText('Bea live')).toBeVisible({ timeout: 8000 });
      await expect(guest.getByText('Sam live')).toBeVisible();
      const pickup = (await host.getByTestId('pick-brick').boundingBox())!;
      await host.mouse.move(pickup.x + pickup.width / 2, pickup.y + pickup.height / 2);
      await host.mouse.down();
      await host.mouse.move(440, 346, { steps: 8 });
      await expect(guest.getByText('Sam has a piece in hand.')).toBeVisible();
      // The name follows the mittens in 3D. It should stay readable while Sam holds still.
      const marker = guest.getByText('Sam', { exact: true });
      await expect(marker).toBeVisible();
      // The pickup is now visible before the first move to the left arrives.
      await expect.poll(async () => (await marker.boundingBox())?.x).toBeLessThan(125);
      const start = (await marker.boundingBox())!;
      await host.mouse.move(855, 346, { steps: 14 });
      await expect.poll(async () => (await marker.boundingBox())!.x - start.x,
        { timeout: 3500 }).toBeGreaterThan(56);
      await host.mouse.up();
      await expect(guest.getByTestId('book-step')).toHaveText('Step 1 of 115');
      await expect(guest.getByTestId('pick-brick')).toBeVisible();
      await expect(marker).toHaveAttribute('data-grip', 'held');
      // The grip changes in React before the next 3D frame returns the piece to the book.
      await expect.poll(async () => (await marker.boundingBox())?.x).toBeLessThan(140);
      const drift = await marker.evaluate(async label => {
        const heights: number[] = [];
        for (let i = 0; i < 24; i++) {
          await new Promise(requestAnimationFrame);
          heights.push(label.getBoundingClientRect().top);
        }
        return Math.max(...heights) - Math.min(...heights);
      });
      expect(drift).toBeLessThan(1);
      await guest.getByTestId('pick-brick').tap();
      await expect(host.getByText('Bea', { exact: true })).toBeVisible();
      await host.getByTestId('place-brick').click();
      await expect(marker).toHaveCount(0);
      await expect(guest.getByTestId('place-brick')).toBeVisible();
      await guest.getByTestId('place-brick').tap();
      for (const page of [host, guest]) {
        await expect(page.getByTestId('book-step')).toHaveText('Step 2 of 115');
      }
      await guest.reload();
      await expect(guest.getByTestId('book-step')).toHaveText('Step 2 of 115');
      await expect(guest.getByText('Sam live')).toBeVisible();
    } finally {
      await host.context().close();
      await guest.context().close();
    }
  });

  test('Each click plays once even when the live update beats the command response', async ({ page }) => {
    await page.addInitScript(listenToTable);
    await page.goto('/');
    await page.getByTestId('start-house-btn').click();
    await page.getByTestId('create-nickname-input').fill('Tim');
    // Let the book accept a tap before the first layout of the 3D table.
    const pendingLayout = await page.addStyleTag({ content: 'div:has(> canvas) { display: none !important }' });
    await page.getByTestId('create-plot-submit').click();
    await page.getByRole('button', { name: 'Close' }).click();
    await page.route('**/commands', async (route) => {
      const response = await route.fetch();
      // Hold the HTTP echo past the end of the seating animation.
      await new Promise((resolve) => setTimeout(resolve, 900));
      await route.fulfill({ response });
    });
    const clicks = () => page.evaluate(() => window.tableSounds.bricks);
    await page.getByTestId('pick-brick').click();
    await expect.poll(clicks, { timeout: 1500 }).toHaveLength(1);
    await pendingLayout.evaluate(style => style.remove());
    const response = page.waitForResponse((res) => res.url().endsWith('/commands'));
    await page.getByTestId('place-brick').click();
    await expect.poll(clicks).toHaveLength(2);
    await response;
    const cuts = await clicks();
    expect(cuts.every(cue => cue.offset >= 0 && cue.duration < cue.bank)).toBe(true);
    expect(cuts[0]!.offset).not.toBe(cuts[1]!.offset);
    await page.waitForTimeout(400);
    expect(await clicks()).toHaveLength(2);
    await openMenu(page);
    await page.getByRole('button', { name: 'Mute sound' }).click();
    await page.reload();
    await openMenu(page);
    await expect(page.getByRole('button', { name: 'Turn sound on' })).toBeVisible();
  });

  test('A piece can travel from the book to its spot in one drag', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('start-house-btn').click();
    await page.getByTestId('create-nickname-input').fill('June');
    await page.getByTestId('create-plot-submit').click();
    await page.getByRole('button', { name: 'Close' }).click();
    const pick = page.getByTestId('pick-brick');
    await pick.hover();
    await page.mouse.down();
    const spot = page.getByTestId('place-brick');
    await expect(spot).toBeVisible({ timeout: 2000 });
    await page.mouse.move(360, 420, { steps: 6 });
    const rect = (await spot.boundingBox())!;
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2, { steps: 5 });
    await expect(spot).toHaveAttribute('data-aligned', 'true');
    await page.mouse.up();
    await expect(page.getByTestId('waiting')).toBeVisible();
  });

  test('dragging to the outer stud of a wide footprint places the brick once', async ({ page }) => {
    await page.setViewportSize({ width: 1680, height: 1080 });
    await page.goto('/');
    await page.getByTestId('start-house-btn').click();
    await page.getByTestId('create-nickname-input').fill('June');
    await page.getByTestId('create-plot-submit').click();
    await page.getByRole('button', { name: 'Close' }).click();

    const moves: string[] = [];
    page.on('request', req => {
      if (req.url().endsWith('/commands')) moves.push(req.postDataJSON().command.type);
    });
    await page.getByTestId('pick-brick').hover();
    await page.mouse.down();
    const spot = page.getByTestId('place-brick');
    await expect(spot).toBeVisible();
    const rect = (await spot.boundingBox())!;
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    await page.mouse.move(x + 120, y, { steps: 7 });
    await expect(spot).not.toHaveAttribute('data-aligned', 'true');
    // The projected two-stud brick is about 135 pixels wide at this size.
    await page.mouse.move(x + 49, y, { steps: 5 });
    await expect(spot).toHaveAttribute('data-aligned', 'true', { timeout: 2000 });
    await page.mouse.up();
    await expect(page.getByTestId('waiting')).toBeVisible();
    expect(moves).toEqual(['place_brick']);
  });

  test('3. Two-Builder Pair Journey: Live Sync, Async Replay, Wrapped Photo Surprise, Anti-Spoiler & Village Non-Leakage', async ({
    browser,
  }) => {
    test.setTimeout(900_000);
    const HOUSE_TITLE = `Mia & Noah Hearth ${Date.now()}`;
    const NORMAL_NOTE = 'Meet me under the mistletoe with hot cocoa!';
    const SEALED_NOTE = 'Merry Christmas Finale Secret 2026!';

    // --- Context 1: Mia (Slot A) ---
    const miaContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const miaPage = await miaContext.newPage();
    const miaErrors = attachErrorCollectors(miaPage);

    await miaPage.goto('/');
    await miaPage.getByTestId('start-house-btn').click();
    await miaPage.getByTestId('create-nickname-input').fill('Mia');
    await miaPage.getByTestId('create-title-input').fill(HOUSE_TITLE);
    await miaPage.getByTestId('create-plot-submit').click();

    await expect(miaPage).toHaveURL(/\/plot\/[A-Za-z0-9_-]+$/);
    await expect(miaPage.getByTestId('plot-workspace')).toBeVisible();
    await assertWebGLCanvasRendered(miaPage);

    // Privacy meta tag check
    const robotsMeta = await miaPage.locator('meta[name="robots"]').getAttribute('content');
    expect(robotsMeta).toBe('noindex, nofollow');

    // Read Pair Link from Share modal and close modal
    await expect(miaPage.getByTestId('pair-link-input')).toBeVisible();
    const pairLinkUrl = await miaPage.getByTestId('pair-link-input').inputValue();
    expect(pairLinkUrl).toMatch(/\/plot\/[A-Za-z0-9_-]+$/);
    const pairKey = pairLinkUrl.split('/plot/')[1]!;
    await miaPage.getByRole('button', { name: 'Close' }).click();

    // Confirm new private Plot does NOT appear in GET /api/village/houses (ADR 0001)
    const villagePrivateCheck = await miaPage.request.get('http://127.0.0.1:5173/api/village/houses');
    const villagePrivateJson = await villagePrivateCheck.text();
    expect(villagePrivateJson).not.toContain(HOUSE_TITLE);
    expect(villagePrivateJson).not.toContain(pairKey);

    // --- Context 2: Noah (Slot B) ---
    const noahContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    let noahPage = await noahContext.newPage();
    const noahErrors = attachErrorCollectors(noahPage);

    await noahPage.goto(pairLinkUrl);
    await expect(noahPage.getByRole('heading', { name: HOUSE_TITLE })).toBeVisible();
    await expect(noahPage.getByText('Mia saved you a seat.')).toBeVisible();
    await noahPage.getByTestId('join-nickname-input').fill('Noah');
    await noahPage.getByTestId('join-claim-btn').click();

    await expect(noahPage.getByTestId('plot-workspace')).toBeVisible();
    await assertWebGLCanvasRendered(noahPage);

    // Confirm live co-play presence connects
    await expect(miaPage.getByText(/Noah live/i)).toBeVisible({ timeout: 10_000 });
    await expect(noahPage.getByText(/Mia live/i)).toBeVisible({ timeout: 10_000 });

    await openMenu(miaPage);
    await miaPage.getByRole('button', { name: 'Send wave emote' }).click();
    await openMenu(miaPage);
    await miaPage.getByTestId('spot-ping-btn').click();
    await miaPage.getByText('Cancel', { exact: true }).click();
    await placePiece(miaPage);
    await expect(miaPage.getByTestId('waiting')).toContainText('Noah');
    await expect(miaPage.getByTestId('pick-brick')).toHaveCount(0);
    await expect(noahPage.getByTestId('book-step')).toHaveText('Step 1 of 115');
    await placePiece(noahPage);
    await expect(miaPage.getByTestId('book-step')).toHaveText('Step 2 of 115');
    await buildTogether(miaPage, noahPage, 2, 16);
    await miaPage.getByTestId('pick-brick').press('Enter');
    await miaPage.getByTestId('partner-fit').click({ timeout: 8000 });
    await expect(miaPage.getByText(/That space fits Noah/)).toBeVisible();
    await expect(miaPage.getByTestId('place-brick')).toBeVisible();
    await miaPage.getByTestId('place-brick').press('Enter');
    await expect(miaPage.getByTestId('waiting')).toBeVisible();
    await placePiece(noahPage);
    await buildTogether(miaPage, noahPage, 18, 19);
    await expect(noahPage.getByTestId('book-step')).toHaveText('Step 20 of 115');

    await noahPage.close();
    await placePiece(miaPage);
    await expect(miaPage.getByTestId('waiting')).toBeVisible();

    // Reopen Pair Link in Noah's context -> Replay banner MUST appear!
    noahPage = await noahContext.newPage();
    const returnedErrors = attachErrorCollectors(noahPage);
    const ack = noahPage.waitForResponse((res) => res.url().endsWith('/ack-replay'));
    await noahPage.goto(pairLinkUrl);
    await expect(noahPage.getByTestId('replay-banner')).toBeVisible();
    expect((await ack).status()).toBe(200);

    // Reload Noah's page -> confirm Replay does NOT trigger again!
    await noahPage.reload();
    await expect(noahPage.getByTestId('plot-workspace')).toBeVisible();
    await noahPage.waitForTimeout(800);
    await expect(noahPage.getByTestId('replay-banner')).toHaveCount(0);

    // --- Wrapped Surprises & Anti-Spoiler ---
    // 1. Mia hides a normal Surprise with note AND generated PNG photo uploaded to R2
    await openMenu(miaPage);
    await miaPage.getByTestId('surprise-btn').click();
    await miaPage.getByTestId('anchor-pick-anchor_interior_mantel').click();
    await miaPage.getByTestId('surprise-note-input').fill(NORMAL_NOTE);

    const pngBuffer = createFestivePostcardPng(160, 120);
    await miaPage.getByTestId('surprise-photo-input').setInputFiles({
      name: 'holiday-postcard.png',
      mimeType: 'image/png',
      buffer: pngBuffer,
    });
    await expect(miaPage.getByText(/160x120 . .*EXIF stripped/i)).toBeVisible();

    const photoUploadPromise = miaPage.waitForResponse(
      (res) => res.url().includes('/surprises/photo') && res.request().method() === 'POST',
    );
    await miaPage.getByTestId('surprise-submit-btn').click();
    const photoUploadRes = await photoUploadPromise;
    expect(photoUploadRes.status()).toBe(201);
    const uploadedMeta = (await photoUploadRes.json()) as { photoObjectKey: string };

    // 2. Mia hides a second Surprise with "Keep sealed until Lights On" checked
    await openMenu(miaPage);
    await miaPage.getByTestId('surprise-btn').click();
    await miaPage.getByTestId('anchor-pick-anchor_interior_hearth_left').click();
    await miaPage.getByTestId('surprise-note-input').fill(SEALED_NOTE);
    await miaPage.getByTestId('surprise-seal-checkbox').check();
    await miaPage.getByTestId('surprise-submit-btn').click();

    // Verify anti-spoiler at API boundary for Noah BEFORE Stage 4 completes
    const noahPreFinaleApi = await noahPage.request.get(
      `http://127.0.0.1:5173/api/plots/${encodeURIComponent(pairKey)}?slot=B`,
      { headers: { Authorization: `Bearer ${pairKey}` } },
    );
    expect(noahPreFinaleApi.status()).toBe(200);
    const noahPreFinaleText = await noahPreFinaleApi.text();
    expect(noahPreFinaleText).not.toContain(SEALED_NOTE);
    expect(noahPreFinaleText).not.toContain(NORMAL_NOTE); // still wrapped!

    await openMenu(noahPage);
    // Noah sees 2 Surprises: 1 Unwrap, 1 Sealed
    await expect(noahPage.getByText(/Surprises \(2\)/)).toBeVisible({ timeout: 10_000 });

    // Clicking the sealed Surprise must NOT open keepsake modal or reveal note
    await noahPage.getByRole('button', { name: /Sealed #2/i }).click();
    await expect(noahPage.getByTestId('keepsake-modal')).toHaveCount(0);
    await expect(noahPage.locator('body')).not.toContainText(SEALED_NOTE);

    // Clicking the normal Surprise unwraps it and displays both note AND loaded R2 photo!
    await openMenu(noahPage);
    await noahPage.getByRole('button', { name: /Unwrap #1!/i }).click();
    await expect(noahPage.getByTestId('keepsake-modal')).toBeVisible();
    await expect(noahPage.getByTestId('keepsake-note-text')).toHaveText(NORMAL_NOTE);

    const keepsakeImg = noahPage.getByTestId('keepsake-photo-img');
    await expect(keepsakeImg).toBeVisible({ timeout: 10_000 });
    await expect
      .poll(
        () => keepsakeImg.evaluate((el) => (el as HTMLImageElement).naturalWidth),
        { timeout: 10_000 },
      )
      .toBeGreaterThan(0);

    await noahPage.getByTestId('keepsake-close-btn').click();
    await expect(noahPage.getByTestId('keepsake-modal')).toHaveCount(0);

    await placePiece(noahPage);
    // A phone with a fast clock should still hear the same click as the laptop.
    await noahPage.evaluate(() => {
      const now = Date.now;
      Date.now = () => now() + 600;
    });
    await buildTogether(miaPage, noahPage, 21, 90);
    const pair = [miaPage, noahPage];
    for (const page of pair) {
      await expect(page.getByTestId('book-step')).toHaveText('Step 91 of 115');
      await page.getByTestId('pick-brick').press('Enter');
    }
    for (const page of pair) {
      await expect(page.getByTestId('heart-A')).toHaveText('Mia');
      await expect(page.getByTestId('heart-B')).toHaveText('Noah');
      await expect(page.getByTestId('heart-A')).toBeVisible();
      await expect(page.getByTestId('heart-B')).toBeVisible();
    }
    // Visibility alone passes for a name that rises above the top of the screen.
    await Promise.all(pair.map(async page => {
      const visible = await page.evaluate(async () => {
        const since = performance.now();
        const labels = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="heart-A"], [data-testid="heart-B"]'));
        const header = document.querySelector('.build-head')!;
        const book = document.querySelector('.book')!;
        do {
          await new Promise(requestAnimationFrame);
          for (const label of labels) {
            const box = label.getBoundingClientRect();
            if (box.top < header.getBoundingClientRect().bottom || box.bottom > book.getBoundingClientRect().top ||
                box.left < 0 || box.right > innerWidth) return [label.textContent, box.left, box.top];
          }
        } while (performance.now() - since < 1300);
        return labels.length;
      });
      expect(visible).toBe(2);
    }));
    await noahPage.getByTestId('place-brick').click();
    await expect(noahPage.getByTestId('waiting')).toBeVisible();
    await expect(miaPage.getByTestId('heart-B')).toHaveAttribute('data-grip', 'ready');
    await expect(miaPage.getByTestId('heart-A')).toHaveAttribute('data-grip', 'held');
    await expect(noahPage.getByTestId('pick-brick')).toHaveCount(0);
    await Promise.all(pair.map(page => page.evaluate(() => {
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        document.body.dataset.windowClick = String(performance.timeOrigin + performance.now());
        AudioBufferSourceNode.prototype.start = start;
        return start.apply(this, args);
      };
    })));
    await miaPage.getByTestId('place-brick').press('Enter');
    await Promise.all(pair.map(page => expect(page.getByTestId('heart-lit')).toBeVisible()));
    const clicks = await Promise.all(pair.map(page => page.evaluate(() => Number(document.body.dataset.windowClick))));
    expect(Math.abs(clicks[0]! - clicks[1]!)).toBeLessThan(140);
    await buildTogether(miaPage, noahPage, 92, 114);
    await placePiece(noahPage);
    await expect(noahPage.getByTestId('waiting')).toBeVisible();
    await expect(miaPage.getByTestId('lights-on-finale-banner')).toHaveCount(0);
    await placePiece(miaPage);

    await expect(miaPage.getByTestId('stage-badge')).toHaveText('Lights on', { timeout: 10_000 });
    await expect(noahPage.getByTestId('stage-badge')).toHaveText('Lights on', { timeout: 10_000 });
    await expect(noahPage.getByTestId('lights-on-finale-banner')).toBeVisible();

    await openMenu(noahPage);
    // Sealed finale Surprise is now automatically unsealed for Noah!
    await expect(noahPage.getByRole('button', { name: /Unwrap #2!/i })).toBeVisible();
    await noahPage.getByRole('button', { name: /Unwrap #2!/i }).click();
    await expect(noahPage.getByTestId('keepsake-modal')).toBeVisible();
    await expect(noahPage.getByTestId('keepsake-note-text')).toHaveText(SEALED_NOTE);
    await noahPage.getByTestId('keepsake-close-btn').click();

    await miaPage.getByRole('button', { name: 'Decorate together' }).click();
    const gift = miaPage.getByTestId('kit-brick-gift_pile');
    await expect.soft(gift).toBeInViewport({ ratio: 0.9, timeout: 1200 });
    await expect.soft(gift).toHaveAttribute('aria-pressed', 'true', { timeout: 1200 });
    await miaPage.getByTestId('kit-brick-butter_brick').click();
    await miaPage.mouse.move(478, 500);
    const decorating = noahPage.getByText('Mia', { exact: true });
    await expect(decorating).toHaveAttribute('data-grip', 'decorating', { timeout: 4000 });
    const before = (await decorating.boundingBox())!;
    await miaPage.mouse.move(966, 500, { steps: 20 });
    await expect.poll(async () => (await decorating.boundingBox())!.x - before.x).toBeGreaterThan(130);
    const drops: string[] = [];
    miaPage.on('request', request => {
      if (request.url().endsWith('/commands') && request.method() === 'POST') {
        const command = request.postDataJSON().command;
        if (command.type === 'place_brick') drops.push(command.brickKind);
      }
    });
    await miaPage.mouse.down();
    await miaPage.mouse.move(710, 510, { steps: 15 });
    await miaPage.mouse.up();
    await miaPage.getByRole('button', { name: 'Done', exact: true }).click();
    expect(drops).toEqual([]);
    await expect(decorating).toHaveCount(0);

    await openMenu(miaPage);
    await miaPage.getByTestId('lift-roof-toggle').click();
    await openMenu(miaPage);
    await miaPage.getByTestId('lift-roof-toggle').click();
    await miaPage.locator('canvas').click();
    await openMenu(miaPage);
    // Mia toggles "Display in Village" ON
    const publishResPromise = miaPage.waitForResponse(
      (res) => res.url().includes('/publish') && res.request().method() === 'POST',
    );
    await miaPage.getByTestId('publish-village-toggle').click();
    const publishRes = await publishResPromise;
    expect(publishRes.status()).toBe(200);
    await expect(miaPage.getByTestId('publish-village-toggle')).toContainText('In Village');

    miaErrors.assertClean();
    noahErrors.assertClean();
    returnedErrors.assertClean();
    await noahContext.close();
    await miaContext.close();

    // --- Context 3: Unauthenticated Visitor Privacy & Non-Leakage Audit ---
    const visitorContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const visitorPage = await visitorContext.newPage();
    const visitorErrors = attachErrorCollectors(visitorPage);

    const villageBodies: string[] = [];
    visitorPage.on('response', async (res) => {
      if (res.url().includes('/api/village/')) {
        const body = await res.text().catch(() => '');
        villageBodies.push(body);
      }
    });

    await visitorPage.goto('/village');
    await expect(visitorPage.getByTestId('village-landing')).toBeVisible();
    await assertWebGLCanvasRendered(visitorPage);

    // Cycle to find Mia & Noah's newly published House
    let foundPublishedHouse = false;
    for (let i = 0; i < 20; i += 1) {
      const title = (await visitorPage.getByTestId('focused-house-title').textContent()) ?? '';
      if (title.includes(HOUSE_TITLE)) {
        foundPublishedHouse = true;
        break;
      }
      await visitorPage.getByTestId('next-house-btn').click();
    }
    expect(foundPublishedHouse, `Published House "${HOUSE_TITLE}" not found in Village`).toBe(true);

    // Ring the published House's doorbell
    const pubDoorbellPromise = visitorPage.waitForResponse(
      (res) => res.url().includes('/reactions') && res.request().method() === 'POST',
    );
    await visitorPage.getByTestId('doorbell-btn').click();
    expect((await pubDoorbellPromise).status()).toBe(200);

    // Assert ZERO Surprise IDs, notes, photo keys, or pairKey appear anywhere in DOM or network responses!
    const allNetworkText = villageBodies.join('\n');
    const domHtml = await visitorPage.content();
    for (const secret of [
      NORMAL_NOTE,
      SEALED_NOTE,
      uploadedMeta.photoObjectKey,
      pairKey,
      'surp_',
      'surprises',
    ]) {
      expect(allNetworkText, `Leaked "${secret}" in public Village API`).not.toContain(secret);
      expect(domHtml, `Leaked "${secret}" in Visitor DOM`).not.toContain(secret);
    }

    visitorErrors.assertClean();
    await visitorContext.close();
  });
});
