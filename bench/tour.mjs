import assert from 'node:assert/strict';
import { setTimeout as pause } from 'node:timers/promises';

// Count live handles on the browser side without retaining the objects under test.
function capture() {
  const proto = WebGL2RenderingContext.prototype;
  window.resources = {};
  window.losses = 0;
  for (const kind of ['Buffer', 'Texture', 'Program', 'VertexArray']) {
    const live = new WeakSet();
    window.resources[kind] = 0;
    const create = proto['create' + kind], remove = proto['delete' + kind];
    proto['create' + kind] = function (...args) {
      const obj = create.apply(this, args);
      if (obj) { live.add(obj); window.resources[kind]++; }
      return obj;
    };
    proto['delete' + kind] = function (obj) {
      if (live.delete(obj)) window.resources[kind]--;
      return remove.call(this, obj);
    };
  }
  document.addEventListener('webglcontextlost', () => window.losses++, true);
  performance.setResourceTimingBufferSize(2000);
}

export async function tour(browser, url, titles, repeat) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1.5,
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.addInitScript(capture);
  await page.goto(new URL('/village', url).href);
  const title = page.getByTestId('focused-house-title');
  const previous = page.getByTestId('prev-house-btn');
  const next = page.getByTestId('next-house-btn');
  const times = [], samples = [];
  const inspect = async (i, step) => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const heap = Object.fromEntries(metrics
      .filter(m => ['JSHeapUsedSize', 'Nodes', 'JSEventListeners'].includes(m.name))
      .map(m => [m.name, m.value]));
    const sample = await page.evaluate(() => {
      const requests = performance.getEntriesByType('resource').filter(e => e.name.includes('/api/village/houses?'));
      return { ...window.resources, lost: window.losses, requests: requests.length,
        bytes: requests.reduce((sum, entry) => sum + entry.decodedBodySize, 0) };
    });
    assert.equal(sample.lost, 0);
    assert(sample.Buffer > 0);
    assert.deepEqual(errors, []);
    samples.push({ i, step, ...sample, ...heap });
    console.log(JSON.stringify(samples.at(-1)));
  };
  if (repeat) {
    // Start from the second visit to the same four houses. The reference
    // includes every mold loaded on this stretch and the original lighting.
    const counts = [];
    await page.getByText(titles[0], { exact: true }).and(title).waitFor();
    for (let lap = 0; lap < 4; lap++) {
      for (const step of [1, -1]) {
        for (let i = 1; i <= 18; i++) {
          await page.keyboard.press(step > 0 ? 'ArrowRight' : 'ArrowLeft');
          await page.getByText(titles[step > 0 ? i : 18 - i], { exact: true }).and(title).waitFor();
          await pause(110);
        }
      }
      await pause(1450);
      await inspect(0, lap);
      counts.push(samples.at(-1).Buffer);
    }
    await page.close();
    assert(counts.slice(1).every(n => n === counts[1]), 'Repeated walks retained graphics buffers: ' + counts);
    return { samples };
  }
  for (const step of [1, -1]) {
    for (let i = step === 1 ? 0 : titles.length - 2; i >= 0 && i < titles.length; i += step) {
      const start = performance.now();
      if (step < 0 || i) await (step > 0 ? next : previous).tap();
      await page.getByText(titles[i], { exact: true }).and(title).waitFor();
      assert.equal(await title.innerText(), titles[i]);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const elapsed = performance.now() - start;
      if (step < 0 || i) times.push(elapsed);
      if (i % 50 === 25) await page.getByTestId('day-night-toggle').tap();
      // Let the camera reach the next house before turning again.
      await pause(Math.max(0, 1130 - elapsed));
      if (i % 40 === 0 || i === titles.length - 1) await inspect(i, step);
    }
    assert(await (step > 0 ? next : previous).isDisabled());
  }
  await page.close();
  times.sort((a,b) => a - b);
  const result = { moves: times.length, medianMs: times[Math.floor(times.length / 2)], p95Ms: times[Math.floor(times.length * .95)] };
  console.log(result);
  return { ...result, samples };
}
