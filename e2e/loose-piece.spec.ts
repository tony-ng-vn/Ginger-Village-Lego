import { expect, test } from '@playwright/test';

test('the loose piece beside the builder can be dragged directly onto its studs', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  try {
    await page.goto('/');
    await page.getByTestId('start-house-btn').tap();
    await page.getByTestId('create-nickname-input').fill('Clover');
    await page.getByTestId('create-plot-submit').tap();
    await page.getByRole('button', { name: 'Close' }).tap();
    const loose = page.getByTestId('loose-piece');
    await expect(loose).toBeVisible({ timeout: 3500 });
    await loose.tap();
    await expect(page.getByTestId('place-brick')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(loose).toBeVisible();

    const session = await page.context().newCDPSession(page);
    const start = (await loose.boundingBox())!;
    const x = start.x + start.width / 2;
    const y = start.y + start.height / 2;
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    const spot = await page.getByTestId('place-brick').boundingBox();
    if (!spot) throw new Error('The studs did not light up.');
    for (let i = 1; i <= 8; i++) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{
        x: x + (spot.x + spot.width / 2 - x) * i / 8,
        y: y + (spot.y + spot.height / 2 - y) * i / 8,
      }] });
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
    await expect(page.getByTestId('waiting')).toBeVisible();
    await expect(loose).toHaveCount(0);
    await expect(page.getByTestId('book-step')).toHaveText('Step 1 of 115');
  } finally {
    await page.context().close();
  }
});

test('an interrupted drag keeps the piece in hand without dropping it on return', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  try {
    await page.goto('/');
    await page.getByTestId('start-house-btn').tap();
    await page.getByTestId('create-nickname-input').fill('Clover');
    await page.getByTestId('create-plot-submit').tap();
    await page.getByRole('button', { name: 'Close' }).tap();
    const session = await page.context().newCDPSession(page);
    const touch = async (type: 'touchStart' | 'touchMove', id: string) => {
      const box = (await page.getByTestId(id).boundingBox())!;
      const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await session.send('Input.dispatchTouchEvent', { type, touchPoints: [point] });
    };
    await touch('touchStart', 'loose-piece');
    const spot = page.getByTestId('place-brick');
    await touch('touchMove', 'place-brick');
    await expect(spot).toHaveAttribute('data-aligned', 'true');
    await page.evaluate(() => {
      window.dispatchEvent(new Event('pagehide'));
      window.dispatchEvent(new Event('pageshow'));
    });
    await expect(spot).not.toHaveAttribute('data-aligned', 'true', { timeout: 1000 });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
    await expect(spot).toBeVisible();
    await expect(page.getByText('Tap the glow')).toBeVisible();
    await spot.tap();
    await expect(page.getByTestId('waiting')).toBeVisible();
  } finally {
    await page.context().close();
  }
});
