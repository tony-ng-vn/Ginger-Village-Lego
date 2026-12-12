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
