import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { setTimeout as delay } from 'node:timers/promises';
import { observe, readPage as readBrowser } from './observe.mjs';
import { tour } from './tour.mjs';
import { finished, game } from './house.mjs';

// Use the exact site bundle against a fresh local database with the site's schema.
const require = createRequire(resolve('apps/worker/package.json'));
const { Miniflare, convertV4MiniflareOptions } = createRequire(require.resolve('wrangler'))('miniflare');
const output = process.argv[2];
assert(output, 'Run node bench/village.mjs bench-results/village.json after pnpm build:site');
const script = readFileSync('dist/server/index.js', 'utf8');
const hash = input => createHash('sha256').update(input).digest('hex');
const publicId = i => 'public-' + String(i).padStart(6, '0');

const styles = process.argv.includes('--mixed') ? game.housePlans.slice(1).map(game.planStamp) : [];

function listing(i) {
  const id = publicId(i);
  const stamp = styles.length ? styles[i % styles.length] : 'brk_';
  const bricks = finished.placedBricks.map(b => ({
    ...b, brickId: stamp + hash(id + b.targetId).slice(0, 10),
  }));
  return [id, 'room-' + i, JSON.stringify(bricks)];
}

async function prepare(db) {
  const directory = 'dist/.openai/drizzle';
  for (const file of readdirSync(directory).filter(f => f.endsWith('.sql')).sort()) {
    const sql = readFileSync(resolve(directory, file), 'utf8').replace(/^--.*$/gm, '');
    await db.batch(sql.split(';').map(s => s.trim()).filter(Boolean).map(s => db.prepare(s)));
  }
}

async function readPage(app, published, limit, offset) {
  const ids = Array.from({ length: published }, (_, i) => publicId(i));
  ids.push(...game.SEEDED_SAMPLE_HOUSES.map(h => h.publicId));
  const url = 'https://village.test/api/village/houses?limit=' + limit + '&cursor=' + offset;
  const times = [];
  let body;
  for (let i = 0; i <= 5; i++) {
    const start = performance.now();
    const response = await app.dispatchFetch(url);
    const text = await response.text();
    const ms = performance.now() - start;
    assert.equal(response.status, 200);
    const { houses, nextCursor } = JSON.parse(text);
    assert.deepEqual(houses.map(h => h.publicId), ids.slice(offset, offset + limit));
    assert.equal(nextCursor, offset + limit >= ids.length ? null : String(offset + limit));
    assert(houses.every(h => h.isSeededSample || h.placedBricks.length === 230));
    if (i) {
      assert.equal(text, body);
      times.push(ms);
    } else body = text;
  }
  const response = await app.dispatchFetch(url + '&catalog=' + game.streetCatalog());
  assert.equal(response.status, 200);
  const packed = await response.text();
  assert.deepEqual(game.readStreet(JSON.parse(packed)), JSON.parse(body));
  const medianMs = times.toSorted((a, b) => a - b)[2];
  console.log(published, limit, offset, medianMs.toFixed(2));
  return { published, limit, offset, medianMs, times, digest: hash(body),
    packedBytes: Buffer.byteLength(packed), packedGzipBytes: gzipSync(packed, { level: 6 }).length,
    rawBytes: Buffer.byteLength(body), gzipBytes: gzipSync(body, { level: 6 }).length };
}

async function walk(browser, url, published, phone) {
  const page = await browser.newPage(phone
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
    : { viewport: { width: 1440, height: 900 } });
  if (stillMode) await page.emulateMedia({ reducedMotion: 'reduce' });
  const layout = phone ? 'phone' : 'laptop';
  const errors = [];
  page.on('pageerror', err => errors.push(err.name));
  page.on('console', message => { if (message.type() === 'error') errors.push('console'); });
  page.on('response', res => { if (!res.ok() && res.status() >= 400) errors.push(res.status()); });
  await page.addInitScript(observe, { relay: true });
  const listing = page.waitForResponse(res => res.url().includes('/api/village/houses'));
  await page.goto(new URL('/village', url).href, { waitUntil: 'domcontentloaded' });
  assert((await listing).ok());
  const title = page.getByTestId('focused-house-title');
  const expected = published ? 'Our house' : game.SEEDED_SAMPLE_HOUSES[0].title;
  await title.filter({ hasText: expected }).waitFor();
  await page.waitForFunction(() => window.readTable.frames.length > 10);
  const start = await page.evaluate(() => performance.now());
  await delay(1500);
  const end = await page.evaluate(() => performance.now());
  const take = async name => {
    if (process.env.NBR_PICTURES) await page.screenshot({
      path: resolve(process.env.NBR_PICTURES, layout + published + name + '.png'), scale: 'css',
    });
  };
  await take('day');
  const times = [];
  for (let i = 0; i < 5; i++) {
    const t = performance.now();
    await page.getByTestId('next-house-btn').click();
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    times.push(performance.now() - t);
    await delay(250);
  }
  await page.getByTestId('day-night-toggle').click();
  await delay(1400);
  const { frames, heap, tasks, lost } = await page.evaluate(readBrowser);
  await take('night');
  await page.close();
  assert.equal(lost, 0);
  assert.deepEqual(errors, []);
  const still = frames.filter(([t]) => t > start && t < end);
  const moving = frames.filter(([t]) => t >= end);
  assert(still.length && moving.length);
  const middle = values => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
  const result = {
    layout, published, firstMs: frames[0][0], longestTaskMs: Math.max(0, ...tasks.map(t => t[1])),
    peakHeapBytes: heap.length ? Math.max(...heap.map(a => a[1])) : null, nextMs: middle(times),
    stillFps: still.length * 1000 / (end - start), draws: middle(still.map(a => a[2])),
    movingOver20: moving.filter(a => a[1] > 20).length, maxGapMs: Math.max(...moving.map(a => a[1])),
  };
  console.log(result);
  return { ...result, start, end, frames, tasks, times };
}

const stillMode = process.argv.includes('--still');
const repeat = process.argv.includes('--repeat');
const tourMode = repeat || process.argv.includes('--tour');
const walkMode = tourMode || stillMode || process.argv.includes('--walk');
let browser;
const app = new Miniflare(convertV4MiniflareOptions({ workers: [{
  name: 'village', modules: true, script, compatibilityDate: '2025-04-01',
  d1Databases: ['VILLAGE_DB'], r2Buckets: ['SURPRISE_PHOTOS'],
}] }));
try {
  const db = await app.getD1Database('VILLAGE_DB');
  await prepare(db);
  const insert = db.prepare(`INSERT INTO public_houses
    (public_id, plot_id, title, slot_a_nickname, slot_b_nickname, is_published, stage, mode,
     lights_on_finale, bricks_json, published_at, updated_at)
    VALUES (?, ?, 'Our house', 'Ruby', 'Mint', 1, 4, 'free_remix', 1, ?, '2026-12-12', '2026-12-12')`);
  const rows = [];
  let size = 0;
  if (walkMode) browser = await chromium.launch({ channel: 'chrome', args: ['--enable-precise-memory-info'] });
  else console.log('Published houses, limit, offset, median ms');
  for (const n of tourMode ? [400] : walkMode ? [0, 400] : [0, 4, 40, 400]) {
    for (; size < n; size += 4) {
      await db.batch(Array.from({ length: 4 }, (_, i) => insert.bind(...listing(size + i))));
    }
    if (tourMode) {
      await db.prepare('UPDATE public_houses SET title = public_id').run();
      const titles = Array.from({ length: n }, (_, i) => publicId(i));
      titles.push(...game.SEEDED_SAMPLE_HOUSES.map(h => h.title));
      rows.push(await tour(browser, await app.ready, titles, repeat));
      continue;
    }
    if (browser) {
      for (const phone of [false, true]) rows.push(await walk(browser, await app.ready, n, phone));
      continue;
    }
    for (const [limit, offset] of [[20, 0], [4, 0], [1, 0], [5, Math.max(0, n - 2)], [3, n + 1]]) {
      rows.push(await readPage(app, n, limit, offset));
    }
  }
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify({ node: process.version, browser: browser?.version(), styles, stillMode,
    bundle: hash(script), rows }) + '\n');
} finally {
  await browser?.close();
  await app.dispose();
}
