import { readFile } from 'node:fs/promises';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { CANONICAL_BLUEPRINT } from '../packages/domain/src/blueprint';

// The pair journey covers the full book. Start this touch test at the front door.
async function finishedHouse(request: APIRequestContext) {
  const created = await request.post('/api/plots', { data: { nickname: 'Ivy' } });
  const { pairKey } = await created.json();
  const plot = '/api/plots/' + pairKey;
  await request.post(plot + '/claim', { data: { slot: 'B', nickname: 'Pip' } });
  for (const piece of CANONICAL_BLUEPRINT) {
    const response = await request.post(plot + '/commands', { data: {
      slot: piece.kit,
      command: {
        type: 'place_brick', brickId: 'placed_' + piece.targetId, actorSlot: piece.kit,
        targetId: piece.targetId, brickKind: piece.brickKind, grid: piece.grid, rotation: piece.requiredRotation,
      },
    } });
    expect(response.ok(), piece.targetId).toBe(true);
    await response.dispose();
  }
  const snapshot = await request.get(plot + '?slot=A');
  const { latestSeq } = (await snapshot.json()).plot;
  for (const slot of ['A', 'B']) {
    await request.post(plot + '/ack-replay', { data: { slot, lastSeenSeq: latestSeq } });
  }
  return '/plot/' + pairKey;
}

test('a phone can carry a decoration to the yard while a partner watches', async ({ browser, page, request }) => {
  const house = await finishedHouse(request);
  const phone = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
  try {
    await page.goto(house);
    await page.getByTestId('pick-builder-a-btn').click();
    await phone.goto(house);
    await phone.getByTestId('pick-builder-b-btn').tap();
    await expect(page.getByText('Pip live')).toBeVisible();
    await phone.getByRole('button', { name: 'Decorate together' }).tap();
    const session = await phone.context().newCDPSession(phone);
    const partner = page.locator('[data-grip="decorating"]');
    const lift = async (kind: string, steps = 12) => {
      const box = (await phone.getByTestId('kit-brick-' + kind).boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let step = 1; step <= steps; step++) {
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{
          x: x + (191 - x) * step / 12, y: y + (499 - y) * step / 12,
        }] });
      }
    };
    const placements: string[] = [];
    phone.on('request', req => {
      if (req.url().endsWith('/commands')) placements.push(req.postDataJSON().command.brickKind);
    });
    // The first few centimeters of travel are still above the book, outside the grid.
    await lift('pixel_snowman', 2);
    await expect(partner).toHaveText('Pip', { timeout: 2400 });
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await expect(partner).toHaveCount(0);
    await lift('gift_pile', 3);
    await expect(partner).toHaveText('Pip');
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(partner).toHaveCount(0);
    await lift('gift_pile');
    await expect(partner).toHaveText('Pip');
    expect(placements).toEqual([]);
    const saved = phone.waitForResponse(response => response.url().endsWith('/commands'));
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    expect((await saved).ok()).toBe(true);
    await expect(partner).toHaveCount(0);
    expect(placements).toEqual(['gift_pile']);
    await session.detach();
  } finally {
    await phone.close();
  }
});

test('a tap on an added brick stacks the next piece and a full spot stays unchanged', async ({ browser, request }) => {
  const phone = await browser.newPage({
    hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
  });
  try {
    await phone.goto(await finishedHouse(request));
    await phone.getByTestId('pick-builder-a-btn').tap();
    await phone.getByRole('button', { name: 'Decorate together' }).tap();
    await phone.getByTestId('kit-brick-butter_brick').tap();
    const placements: number[] = [];
    phone.on('request', req => {
      if (req.url().endsWith('/commands')) placements.push(req.postDataJSON().command.grid.y);
    });
    const place = async (x: number, y: number) => {
      const saved = phone.waitForResponse(res => res.url().endsWith('/commands'), { timeout: 3500 });
      await phone.touchscreen.tap(x, y);
      const result = await saved;
      expect(result.ok()).toBe(true);
      return result.request().postDataJSON().command.grid;
    };
    const base = await place(106, 486);
    await phone.getByRole('button', { name: 'Frosted Cocoa' }).tap();
    expect(await place(106, 477)).toEqual({ ...base, y: 1 });
    await phone.getByTestId('kit-brick-gift_pile').tap();
    expect(await place(106, 461)).toMatchObject({ y: 2 });
    await phone.touchscreen.tap(106, 444);
    await expect(phone.getByText('Try the snow or an open stud.')).toBeVisible({ timeout: 2000 });
    expect(placements).toEqual([0, 1, 2]);
  } finally {
    await phone.close();
  }
});

test('the pair can save a picture of their finished house without publishing it', async ({ browser, request }) => {
  const house = await finishedHouse(request);
  const phone = await browser.newPage({
    hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
  });
  try {
    await phone.goto(house);
    await phone.getByTestId('pick-builder-b-btn').tap();
    await phone.getByTestId('lights-on-finale-banner').waitFor();
    await phone.getByTestId('build-menu').tap();
    const save = phone.getByRole('button', { name: 'Save our postcard' });
    await expect(save).toBeVisible({ timeout: 2000 });
    const downloading = phone.waitForEvent('download', { timeout: 5000 });
    await save.tap();
    const file = await downloading;
    expect(file.suggestedFilename()).toBe('gingerbread-village.jpg');
    const data = await readFile(await file.path());
    // The photo area should contain the warm window light as well as the blue valley.
    const readPicture = (data: Buffer) => phone.evaluate(async bytes => {
      const image = new Image();
      image.src = 'data:image/jpeg;base64,' + bytes;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 64;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0, 128, 64);
      const pixels = ctx.getImageData(12, 8, 104, 34).data;
      let warm = 0;
      let cold = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i], b = pixels[i + 2];
        if (r > b + 45) warm++;
        if (b > r + 25) cold++;
      }
      // Sample across the ridge above the chimney. A few snowflakes can pass through.
      let skyRed = 0;
      const sky = ctx.getImageData(10, 5, 108, 3).data;
      for (let i = 0; i < sky.length; i += 4) skyRed += sky[i];
      return { width: image.width, warm, cold, skyRed: skyRed / (sky.length / 4) };
    }, data.toString('base64'));
    const picture = await readPicture(data);
    expect(picture.width).toBeGreaterThanOrEqual(1200);
    expect(picture.warm).toBeGreaterThan(90);
    expect(picture.cold).toBeGreaterThan(90);
    await phone.getByTestId('build-menu').tap();
    await phone.getByTestId('day-night-toggle').tap();
    const atDusk = phone.waitForEvent('download', { timeout: 5000 });
    await save.tap();
    const dusk = await readPicture(await readFile(await (await atDusk).path()));
    expect(dusk.skyRed).toBeGreaterThan(picture.skyRed + 25);
    const snapshot = await request.get('/api/plots/' + house.split('/').pop() + '?slot=B');
    expect((await snapshot.json()).plot.isPublished).toBe(false);
    await phone.getByRole('button', { name: 'Decorate together' }).tap();
    await expect(phone.getByTestId('kit-brick-gift_pile')).toBeVisible();
  } finally {
    await phone.close();
  }
});

test('the postcard waits for both builders to walk into the picture', async ({ page, request }) => {
  await page.goto(await finishedHouse(request));
  await page.getByTestId('pick-builder-a-btn').click();
  await page.getByTestId('lights-on-finale-banner').waitFor();
  await page.getByTestId('build-menu').click();
  const save = page.getByRole('button', { name: 'Save our postcard' });
  await expect(save).toBeDisabled({ timeout: 1200 });
  await expect(save).toBeEnabled({ timeout: 12_000 });
});
