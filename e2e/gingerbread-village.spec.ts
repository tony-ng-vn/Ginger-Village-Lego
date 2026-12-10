import { expect, test } from '@playwright/test';
import {
  assertWebGLCanvasRendered,
  attachErrorCollectors,
  completeActiveKitInStage,
  createFestivePostcardPng,
} from './helpers';

test.describe('Gingerbread Village End-to-End Journeys', () => {
  test('1a. Snowy Village Smoke — Desktop (1440x900)', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = attachErrorCollectors(page);

    const housesResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/api/village/houses') && res.request().method() === 'GET',
    );
    await page.goto('/');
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

  test('1b. Snowy Village Smoke — Mobile (390x844)', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    const errors = attachErrorCollectors(page);

    await page.goto('/');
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
      'solo-demo-btn',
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

  test('2. Isolated Solo Demo Full 4-Stage Walkthrough (Desktop 1440x900)', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = attachErrorCollectors(page);

    const plotRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/plots')) {
        plotRequests.push(`${req.method()} ${req.url()}`);
      }
    });

    // Record initial Village houses count before Solo Demo
    const beforeVillage = await page.request.get('http://127.0.0.1:5173/api/village/houses');
    const beforeData = (await beforeVillage.json()) as { houses: Array<{ publicId: string }> };
    const beforeIds = beforeData.houses.map((h) => h.publicId);

    await page.goto('/');
    await expect(page.getByTestId('solo-demo-btn')).toBeVisible();
    await page.getByTestId('solo-demo-btn').click();

    await expect(page).toHaveURL(/\/demo$/);
    await expect(page.getByTestId('solo-demo-workspace')).toBeVisible();
    await assertWebGLCanvasRendered(page);

    // Use Lift-off Roof and unwrap the pre-hidden Guildmas Elf interior Surprise
    await page.getByTestId('lift-roof-toggle').click();
    await expect(page.getByTestId('lift-roof-toggle')).toContainText('Lower Roof');

    await page.getByTestId('surprise-item-solo-demo-elf-letter').click();
    await expect(page.getByTestId('keepsake-modal')).toBeVisible();
    await expect(page.getByTestId('keepsake-note-text')).toContainText(/Happy Guildmas/i);
    await page.getByTestId('keepsake-close-btn').click();
    await expect(page.getByTestId('keepsake-modal')).toHaveCount(0);

    // Lower roof again before building
    await page.getByTestId('lift-roof-toggle').click();

    // Complete all 4 Stages by switching between Kit A and Kit B
    for (const expectedStage of [1, 2, 3, 4] as const) {
      await expect(page.getByTestId('stage-badge')).toContainText(`Stage ${expectedStage}`);

      // Complete Kit A half first
      await page.getByTestId('kit-switch-a').click();
      await completeActiveKitInStage(page, 'A', true);

      // Must NOT advance Stage while Kit B half is still incomplete!
      await expect(page.getByTestId('stage-badge')).toContainText(`Stage ${expectedStage}`);

      // Switch to Kit B and complete Kit B half -> Stage advances!
      await page.getByTestId('kit-switch-b').click();
      await completeActiveKitInStage(page, 'B', true);
    }

    // Confirm Stage 4 Lights On Cozy Night finale & Free Remix unlock
    await expect(page.getByTestId('stage-badge')).toHaveText('Free Remix');
    await expect(page.getByTestId('lights-on-finale-banner')).toBeVisible();
    await expect(page.getByTestId('day-night-toggle')).toContainText('Day'); // Cozy Night active!

    // Confirm ZERO network requests were made to /api/plots
    expect(plotRequests).toEqual([]);

    // Return to Village and confirm Solo Demo did not pollute Village
    await page.getByRole('button', { name: 'Back to Village' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('village-landing')).toBeVisible();

    const afterVillage = await page.request.get('http://127.0.0.1:5173/api/village/houses');
    const afterData = (await afterVillage.json()) as { houses: Array<{ publicId: string }> };
    expect(afterData.houses.map((h) => h.publicId)).toEqual(beforeIds);
    expect(plotRequests).toEqual([]);

    errors.assertClean();
    await context.close();
  });

  test('3. Two-Builder Pair Journey: Live Sync, Async Replay, Wrapped Photo Surprise, Anti-Spoiler & Village Non-Leakage', async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const HOUSE_TITLE = 'Mia & Noah Hearth';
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
    await expect(noahPage.getByText(/Join Mia's Gingerbread House/i)).toBeVisible();
    await noahPage.getByTestId('join-nickname-input').fill('Noah');
    await noahPage.getByTestId('join-claim-btn').click();

    await expect(noahPage.getByTestId('plot-workspace')).toBeVisible();
    await assertWebGLCanvasRendered(noahPage);

    // Confirm live co-play presence connects
    await expect(miaPage.getByText(/Noah live/i)).toBeVisible({ timeout: 10_000 });
    await expect(noahPage.getByText(/Mia live/i)).toBeVisible({ timeout: 10_000 });

    // Mia sends a festive emote & triggers Spot Ping tool
    await miaPage.getByTestId('emote-wheel-btn').click();
    await miaPage.getByRole('button', { name: 'Send wave emote' }).click();
    await miaPage.getByTestId('spot-ping-btn').click();
    await miaPage.getByTestId('spot-ping-btn').click(); // toggle back to build

    // Live co-play Stage 1: Mia places Kit A bricks; Noah sees Kit A reach 4/4 live and places Kit B bricks -> Stage 2!
    await completeActiveKitInStage(miaPage, 'A', false);
    await expect(noahPage.getByTestId('kit-a-progress')).toContainText('4/4', { timeout: 10_000 });
    await expect(noahPage.getByTestId('stage-badge')).toContainText('Stage 1');

    await completeActiveKitInStage(noahPage, 'B', false);
    await expect(miaPage.getByTestId('stage-badge')).toContainText('Stage 2', { timeout: 10_000 });
    await expect(noahPage.getByTestId('stage-badge')).toContainText('Stage 2', { timeout: 10_000 });

    // --- Async Replay Check ---
    // Close Noah's tab while Mia builds Stage 2 Kit A
    await noahPage.close();
    await completeActiveKitInStage(miaPage, 'A', false);
    await expect(miaPage.getByTestId('kit-a-progress')).toContainText('7/7');

    // Reopen Pair Link in Noah's context -> Replay banner MUST appear!
    noahPage = await noahContext.newPage();
    attachErrorCollectors(noahPage);
    await noahPage.goto(pairLinkUrl);
    await expect(noahPage.getByTestId('plot-workspace')).toBeVisible();
    await expect(noahPage.getByTestId('replay-banner')).toBeVisible({ timeout: 10_000 });

    // Skip Replay -> verify ack-replay returns 200
    const ackResPromise = noahPage.waitForResponse(
      (res) => res.url().includes('/ack-replay') && res.request().method() === 'POST',
    );
    await noahPage.getByTestId('replay-skip-btn').click();
    expect((await ackResPromise).status()).toBe(200);

    // Reload Noah's page -> confirm Replay does NOT trigger again!
    await noahPage.reload();
    await expect(noahPage.getByTestId('plot-workspace')).toBeVisible();
    await noahPage.waitForTimeout(800);
    await expect(noahPage.getByTestId('replay-banner')).toHaveCount(0);

    // --- Wrapped Surprises & Anti-Spoiler ---
    // 1. Mia hides a normal Surprise with note AND generated PNG photo uploaded to R2
    await miaPage.getByTestId('surprise-btn').click();
    await miaPage.getByTestId('anchor-pick-anchor_interior_mantel').click();
    await miaPage.getByTestId('surprise-note-input').fill(NORMAL_NOTE);

    const pngBuffer = createFestivePostcardPng(160, 120);
    await miaPage.getByTestId('surprise-photo-input').setInputFiles({
      name: 'holiday-postcard.png',
      mimeType: 'image/png',
      buffer: pngBuffer,
    });
    await expect(miaPage.getByText(/160x120 · .*EXIF stripped/i)).toBeVisible();

    const photoUploadPromise = miaPage.waitForResponse(
      (res) => res.url().includes('/surprises/photo') && res.request().method() === 'POST',
    );
    await miaPage.getByTestId('surprise-submit-btn').click();
    const photoUploadRes = await photoUploadPromise;
    expect(photoUploadRes.status()).toBe(201);
    const uploadedMeta = (await photoUploadRes.json()) as { photoObjectKey: string };

    // 2. Mia hides a second Surprise with "Keep sealed until Lights On" checked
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

    // Noah sees 2 Surprises: 1 Unwrap, 1 Sealed
    await expect(noahPage.getByText(/Surprises \(2\)/)).toBeVisible({ timeout: 10_000 });

    // Clicking the sealed Surprise must NOT open keepsake modal or reveal note
    await noahPage.getByRole('button', { name: /Sealed #2/i }).click();
    await expect(noahPage.getByTestId('keepsake-modal')).toHaveCount(0);
    await expect(noahPage.locator('body')).not.toContainText(SEALED_NOTE);

    // Clicking the normal Surprise unwraps it and displays both note AND loaded R2 photo!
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

    // --- Finish Stages 2, 3, and 4 Cooperatively ---
    // Stage 2: Noah finishes Kit B -> Stage 3
    await completeActiveKitInStage(noahPage, 'B', false);
    await expect(miaPage.getByTestId('stage-badge')).toContainText('Stage 3', { timeout: 10_000 });
    await expect(noahPage.getByTestId('stage-badge')).toContainText('Stage 3', { timeout: 10_000 });

    // Stage 3: Mia completes Kit A, Noah completes Kit B -> Stage 4
    await completeActiveKitInStage(miaPage, 'A', false);
    await completeActiveKitInStage(noahPage, 'B', false);
    await expect(miaPage.getByTestId('stage-badge')).toContainText('Stage 4', { timeout: 10_000 });
    await expect(noahPage.getByTestId('stage-badge')).toContainText('Stage 4', { timeout: 10_000 });

    // Stage 4: Mia completes Kit A, Noah completes Kit B -> Cozy Night Finale + Free Remix!
    await completeActiveKitInStage(miaPage, 'A', false);
    await completeActiveKitInStage(noahPage, 'B', false);

    await expect(miaPage.getByTestId('stage-badge')).toHaveText('Free Remix', { timeout: 10_000 });
    await expect(noahPage.getByTestId('stage-badge')).toHaveText('Free Remix', { timeout: 10_000 });
    await expect(noahPage.getByTestId('lights-on-finale-banner')).toBeVisible();

    // Sealed finale Surprise is now automatically unsealed for Noah!
    await expect(noahPage.getByRole('button', { name: /Unwrap #2!/i })).toBeVisible();
    await noahPage.getByRole('button', { name: /Unwrap #2!/i }).click();
    await expect(noahPage.getByTestId('keepsake-modal')).toBeVisible();
    await expect(noahPage.getByTestId('keepsake-note-text')).toHaveText(SEALED_NOTE);
    await noahPage.getByTestId('keepsake-close-btn').click();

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

    await visitorPage.goto('/');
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
