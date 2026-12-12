import { expect, test, type Locator } from '@playwright/test';

async function artwork(images: Locator) {
  await images.first().waitFor();
  return images.evaluateAll(async elements => {
    const density = devicePixelRatio;
    const coverage = await Promise.all(elements.map(async element => {
      const image = element as HTMLImageElement;
      await image.decode();
      const pixels = await createImageBitmap(image);
      const ratio = pixels.width / (image.getBoundingClientRect().width * density);
      pixels.close();
      return ratio;
    }));
    const bytes = (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
      .filter(resource => resource.initiatorType === 'img')
      .reduce((sum, resource) => sum + resource.encodedBodySize, 0);
    return { coverage: Math.min(...coverage), bytes };
  });
}

test('a laptop loads the cover and album without downloading every full print', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const title = await artwork(page.getByRole('img', { name: 'Gingerbread Village' }));
  expect(title.coverage).toBeGreaterThanOrEqual(1);
  expect(title.bytes).toBeGreaterThan(0);
  expect.soft(title.bytes).toBeLessThan(100_000);

  await page.goto('/village?plans');
  const thumbnails = await artwork(page.getByRole('button', { pressed: false }).locator('img'));
  expect(thumbnails.coverage).toBeGreaterThanOrEqual(1);
  expect(thumbnails.bytes).toBeGreaterThan(0);
  expect(thumbnails.bytes).toBeLessThan(500_000);
});

test('a dense phone gets enough pixels to read the icing', async ({ browser }) => {
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  try {
    await phone.goto('/');
    const title = await artwork(phone.getByRole('img', { name: 'Gingerbread Village' }));
    expect(title.coverage).toBeGreaterThanOrEqual(1);
    expect(title.bytes).toBeGreaterThan(0);
    expect(title.bytes).toBeLessThan(180_000);
  } finally {
    await phone.close();
  }
});

test('the book illustrates a later piece even when its artwork download is unavailable', async ({ browser, request }) => {
  const { pairKey } = await (await request.post('/api/plots', {
    data: { nickname: 'Ruby' },
  })).json();
  const a = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const b = await browser.newPage();
  try {
    const path = '/plot/' + pairKey;
    await b.goto(path);
    await b.getByTestId('join-nickname-input').fill('Mint');
    await b.getByTestId('join-claim-btn').click();
    await a.route(/\/pieces\/.*butter_brick_golden_caramel\.webp$/, route => route.abort());
    await a.goto(path);
    await a.getByTestId('pick-builder-a-btn').click();
    await expect(a.getByText('Mint live')).toBeVisible();
    const pair = [a, b];
    for (let step = 1; step <= 2; step++) {
      await Promise.all(pair.map(async page => {
        await expect(page.getByTestId('book-step')).toHaveText('Step ' + step + ' of 115');
        await page.getByTestId('pick-brick').click();
        await page.getByTestId('place-brick').click();
      }));
    }
    await expect(a.getByTestId('book-step')).toHaveText('Step 3 of 115');
    const piece = a.getByTestId('pick-brick').getByRole('img', { name: 'Gingerbread brick 1 x 2' });
    const ink = await piece.evaluate(async el => {
      if (el instanceof HTMLImageElement) await el.decode().catch(() => {});
      const paper = document.createElement('canvas');
      paper.width = 48;
      paper.height = 40;
      const context = paper.getContext('2d')!;
      try {
        context.drawImage(el as HTMLCanvasElement, 0, 0, paper.width, paper.height);
      } catch {
        return 0;
      }
      const { data } = context.getImageData(0, 0, paper.width, paper.height);
      let color = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3]! > 128 && data[i]! > data[i + 2]! + 35) color++;
      }
      return color;
    });
    expect(ink).toBeGreaterThan(200);
    expect(ink).toBeLessThan(1750);
  } finally {
    await a.context().close();
    await b.context().close();
  }
});
