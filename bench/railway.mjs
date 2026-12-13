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
} finally {
  await browser.close();
}
