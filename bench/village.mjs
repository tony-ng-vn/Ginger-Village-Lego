import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { finished, game } from './house.mjs';

// Use the exact site bundle against a fresh local database with the site's schema.
const require = createRequire(resolve('apps/worker/package.json'));
const { Miniflare, convertV4MiniflareOptions } = createRequire(require.resolve('wrangler'))('miniflare');
const output = process.argv[2];
assert(output, 'Run node bench/village.mjs bench-results/village.json after pnpm build:site');
const script = readFileSync('dist/server/index.js', 'utf8');
const hash = input => createHash('sha256').update(input).digest('hex');
const publicId = i => 'public-' + String(i).padStart(6, '0');

function listing(i) {
  const id = publicId(i);
  const bricks = finished.placedBricks.map(b => ({
    ...b, brickId: 'brk_' + hash(id + b.targetId).slice(0, 10),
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
  const medianMs = times.toSorted((a, b) => a - b)[2];
  console.log(published, limit, offset, medianMs.toFixed(2));
  return { published, limit, offset, medianMs, times, digest: hash(body),
    rawBytes: Buffer.byteLength(body), gzipBytes: gzipSync(body, { level: 6 }).length };
}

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
  console.log('Published houses, limit, offset, median ms');
  for (const n of [0, 4, 40, 400]) {
    for (; size < n; size += 4) {
      await db.batch(Array.from({ length: 4 }, (_, i) => insert.bind(...listing(size + i))));
    }
    for (const [limit, offset] of [[20, 0], [1, 0], [5, Math.max(0, n - 2)], [3, n + 1]]) {
      rows.push(await readPage(app, n, limit, offset));
    }
  }
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify({ node: process.version, bundle: hash(script), rows }) + '\n');
} finally {
  await app.dispose();
}
