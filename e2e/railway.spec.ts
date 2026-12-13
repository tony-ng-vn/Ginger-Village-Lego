import { test, expect } from '@playwright/test';

test('a keyboard player joins the rails, rides the train and keeps a delivery after reloading', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/village?town');
  await page.getByRole('link', { name: 'Play railway' }).click();
  const send = page.getByRole('button', { name: 'Send train' });
  await expect(send).toBeDisabled();
  await page.locator('[data-hint]').press('Enter');
  await send.press('Enter');
  await page.getByRole('button', { name: 'Wide view' }).click({ timeout: 2500 });
  await expect(page.getByRole('button', { name: 'Ride along' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('rabbit got a present', { timeout: 12000 });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Peppermint Point' })).toBeVisible();
  await page.getByRole('button', { name: 'Hearth Square, delivered' }).click();
  await page.locator('[data-hint]').press('Enter');
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(send).toBeDisabled();
});

test('a small phone can help the whole town without motion or a second builder', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 },
    isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  try {
    await page.goto('/village?town&railway');
    for (let i = 0; i < 8; i++) {
      const send = page.getByRole('button', { name: 'Send train' });
      const hint = page.getByRole('button', { name: 'Hint', exact: true });
      await expect(send).toBeVisible();
      for (let j = 0; j < 63 && !await send.isEnabled(); j++) {
        if (!await page.locator('[data-hint]').count()) await hint.tap();
        await page.locator('[data-hint]').tap();
      }
      await send.tap();
      await expect(page.getByRole('status')).toContainText('got a present', { timeout: 1800 });
      await page.getByRole('button', { name: i === 7 ? 'Ride again' : 'Next stop' }).tap();
    }
    await expect(page.getByRole('button', { name: /, delivered/ })).toHaveCount(8);
    await page.getByRole('link', { name: 'Our town' }).tap();
    await expect(page.getByText('0 of 21 homes')).toBeVisible();
    await expect(page.getByRole('img', { name: /8 gifts delivered/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Play railway' })).toContainText('8/8');
  } finally {
    await page.close();
  }
});


test('a returning player keeps the railway playable without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...opts: unknown[]) {
      return kind.includes('webgl') ? null : Reflect.apply(get, this, [kind, ...opts]);
    } as typeof get;
  });
  await page.goto('/village?town&railway');
  await expect(page.locator('.paper-map')).toBeVisible();
  await page.locator('[data-hint]').click();
  await page.getByRole('button', { name: 'Send train' }).click();
  await expect(page.getByRole('status')).toContainText('got a present');
});

test('two players can exchange a custom line without spending or awarding town stamps', async ({ page, browser }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/village?town&railway');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Make a line').click();
  const lay = (cell: number) => page.locator('[data-cell="' + cell + '"]').click();
  await expect(button('Play line')).toBeDisabled();
  await lay(16);
  await lay(21);
  await expect(page.locator('[data-cell="20"]')).toBeDisabled();
  await button('Undo').click();
  for (const cell of [17, 12, 7, 8, 9]) await lay(cell);
  const code = await page.getByLabel('Your line code').inputValue();
  expect(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(code).toMatch(/^GB-[A-Z0-9]+$/);
  await button('Play line').click();
  await expect(page.getByRole('heading', { name: 'Custom line' })).toBeVisible();
  const guest = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await guest.goto('/village?town&railway');
    await guest.getByRole('button', { name: 'Make a line' }).click();
    const enter = guest.getByLabel('Enter a line code');
    await enter.fill('GB-ZZZ');
    await enter.press('Enter');
    await expect(guest.getByRole('alert')).toBeVisible();
    await enter.fill(code);
    await enter.press('Enter');
    await expect(guest.getByRole('heading', { name: 'Custom line' })).toBeVisible();
    const send = guest.getByRole('button', { name: 'Send train' });
    for (let i = 0; i < 22 && !await send.isEnabled(); i++) {
      if (!await guest.locator('[data-hint]').count()) await guest.getByRole('button', { name: 'Hint' }).click();
      await guest.locator('[data-hint]').click();
    }
    await send.click();
    await expect(guest.getByRole('status')).toContainText('got a present');
    await guest.getByRole('button', { name: 'Town routes' }).click();
    await expect(guest.getByRole('heading', { name: 'Hearth Square' })).toBeVisible();
    await expect(guest.getByRole('button', { name: /, delivered/ })).toHaveCount(0);
  } finally { await guest.close(); }
});

test('the cover offers a railway trip beside the shared house on small screens', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('gingerbread:latest-paired-book', '/plot/' + 'a'.repeat(32)));
  await page.reload();
  const train = page.getByRole('link', { name: 'Play railway' });
  await expect(page.getByTestId('resume-house-btn')).toBeVisible();
  await expect(train).toBeVisible({ timeout: 2500 });
  for (const [width, height] of [[320, 568], [568, 320], [704, 390], [820, 1180]]) {
    await page.setViewportSize({ width, height });
    const controls = page.locator('footer :is(a, button)');
    expect(await controls.count()).toBe(5);
    for (const control of await controls.all()) {
      const rect = (await control.boundingBox())!;
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y + rect.height).toBeLessThanOrEqual(height);
      expect(rect.x + rect.width).toBeLessThanOrEqual(width);
    }
  }
  await train.click();
  await expect(page.getByRole('heading', { name: 'Hearth Square' })).toBeVisible();
});

test('rotating a still board fits the same tracks under the buttons as a fresh load', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('/village?town&railway');
  const canvas = page.locator('.rail-board canvas');
  await canvas.waitFor();
  await page.waitForTimeout(600);
  await page.setViewportSize({ width: 320, height: 480 });
  await page.waitForTimeout(600);
  const rotated = await canvas.screenshot();
  await page.reload();
  await canvas.waitFor();
  await page.waitForTimeout(600);
  const fresh = await canvas.screenshot();
  // Compare only the board, excluding the surrounding animated sky.
  const diff = await page.evaluate(async urls => {
    const pixels = await Promise.all(urls.map(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const ctx = document.createElement('canvas').getContext('2d')!;
      ctx.drawImage(image, 0, 0, 64, 64);
      return ctx.getImageData(0, 0, 64, 64).data;
    }));
    let delta = 0;
    for (let i = 0; i < pixels[0].length; i++) delta += Math.abs(pixels[0][i] - pixels[1][i]);
    return delta / pixels[0].length;
  }, [rotated, fresh].map(file => 'data:image/png;base64,' + file.toString('base64')));
  expect(diff).toBeLessThan(2);
  for (const [width, height] of [[320, 480], [480, 320], [568, 320], [667, 375]]) {
    await page.setViewportSize({ width, height });
    for (const name of ['Mute', 'Make a line', 'Hearth Square']) {
      await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: .99 });
    }
  }
});

test('a single drag can draw, retrace and finish the same line as the arrow keys', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/village?town&railway');
  const open = page.getByRole('button', { name: 'Make a line' });
  const paper = page.getByRole('group', { name: 'Draw a railway' });
  const code = page.getByLabel('Your line code');
  await open.click();
  const rect = (await paper.boundingBox())!;
  const move = (i: number) => page.mouse.move(rect.x + (i % 5 + .5) * rect.width / 5,
    rect.y + (Math.floor(i / 5) + .5) * rect.height / 5);
  await move(15);
  await page.mouse.down();
  for (const i of [16, 21, 20, 16, 17, 7, 9]) await move(i);
  await page.mouse.up();
  await expect(code).toHaveValue('GB-45H');
  await page.keyboard.press('Escape');
  await open.click();
  await paper.focus();
  for (const key of ['Right', 'Right', 'Up', 'Up', 'Right', 'Right']) await page.keyboard.press('Arrow' + key);
  await expect(code).toHaveValue('GB-45H');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('button', { name: 'Play line' })).toBeDisabled();
});
