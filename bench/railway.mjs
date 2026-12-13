// Run against a local production preview. Start with a completed stamp book
// so switching between every map never depends on animation timing.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  await page.addInitScript(() => {
    for (let i = 0; i < 8; i++) localStorage.setItem('ginger:rail:v1:' + i, '1');
    window.buffers = 0;
    const api = WebGL2RenderingContext.prototype;
    // Count frames sent to the canvas, excluding offscreen shadow passes.
    window.frames = 0;
    const clear = api.clear;
    api.clear = function (mask) {
      if ((mask & this.COLOR_BUFFER_BIT) && !this.getParameter(this.DRAW_FRAMEBUFFER_BINDING)) window.frames++;
      return clear.call(this, mask);
    };
    const create = api.createBuffer, remove = api.deleteBuffer;
    const live = new WeakSet();
    api.createBuffer = function () {
      const buffer = create.call(this);
      if (buffer) { live.add(buffer); window.buffers++; }
      return buffer;
    };
    api.deleteBuffer = function (buffer) {
      if (live.delete(buffer)) window.buffers--;
      remove.call(this, buffer);
    };
  });
  await page.goto(new URL('/village?town&railway', process.argv[2] ?? 'http://127.0.0.1:4173').href);
  await page.waitForFunction(() => window.buffers > 0);
  const stops = page.getByRole('group', { name: 'Destinations' }).getByRole('button');
  const counts = [];
  for (let round = 0; round < 4; round++) {
    for (let i = 1; i <= 8; i++) {
      await stops.nth(i % 8).click();
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    }
    // Allow deferred renderer cleanup to finish before comparing like scenes.
    await page.waitForTimeout(500);
    counts.push(await page.evaluate(() => window.buffers));
  }
  console.log('Outstanding WebGL buffers after each circuit', counts);
  assert(counts.every(n => n > 0 && n === counts[0]), 'Revisiting the same railway retained graphics buffers');
  const measure = async () => {
    await page.waitForTimeout(600);
    return page.evaluate(async () => {
      const first = window.frames, start = performance.now();
      await new Promise(done => setTimeout(done, 2000));
      return Math.round(1000 * (window.frames - first) / (performance.now() - start));
    });
  };
  const still = await measure();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const idle = await measure();
  const button = name => page.getByRole('button', { name, exact: true });
  await button('Make a line').click();
  const drawing = await measure();
  await button('Close designer').click();
  await page.locator('[data-hint]').click();
  await button('Send train').click();
  const riding = await measure();
  console.log('Frames per second', { still, idle, drawing, riding });
  assert(still === 0 && drawing === 0, 'A covered or still board kept drawing');
  assert(idle > 0 && idle <= 20, 'Waiting at the station should use a slower cadence');
  assert(riding > 0, 'The train must move again after closing the designer');
} finally {
  await browser.close();
}
