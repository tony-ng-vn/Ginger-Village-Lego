import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { cpus, arch, platform, loadavg } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, webkit } from '@playwright/test';
import { serve } from './server.mjs';
import { observe, readPage } from './observe.mjs';

const [, , output, mode = 'hosted', scenario = 'build', count = '115', engine = 'chrome', latency = '0'] = process.argv;
const root = process.cwd();
const socket = mode === 'socket';
const relay = mode === 'relay';
const meter = process.env.NBR_STORAGE === '1';
const steps = Number(count);
const rtt = Number(latency);
assert(output && ['hosted', 'socket', 'relay'].includes(mode) && ['build', 'idle', 'scenes'].includes(scenario));
assert(['chrome', 'webkit', 'unlocked'].includes(engine));
assert(Number.isInteger(steps) && steps > 0 && (scenario === 'idle' || steps <= 115));
assert(Number.isFinite(rtt) && rtt >= 0 && rtt <= 1000);
process.env.WRANGLER_LOG = 'error';
const laptop = { viewport: { width: 1440, height: 900 } };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const errors = [];
const pages = {};
const settings = { mode, scenario, steps, engine, rtt, platform: platform(), arch: arch(), cpu: cpus()[0]?.model,
  loadStart: loadavg(), node: process.version, commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() };
if (meter) assert(!socket && scenario !== 'scenes', 'Choose a hosted or relay room for the storage meter');
const table = await serve({ root, socket, rtt, meter });
let browser;

async function open(layout, url) {
  const page = await browser.newPage(layout);
  page.setDefaultTimeout(15000);
  page.on('request', req => {
    const target = new URL(req.url());
    if (target.protocol.startsWith('http') && target.origin !== table.url) errors.push('external');
  });
  page.on('pageerror', err => errors.push(err.name));
  page.on('console', message => {
    if (message.type() === 'error') errors.push('console');
  });
  page.on('response', response => { if (response.status() >= 400) errors.push(response.status()); });
  await page.addInitScript(observe, { relay });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return page;
}

async function drawn(page) {
  await page.waitForFunction(() => window.readTable.frames.length >= 3);
}

async function collect(page, name) {
  const metrics = await page.evaluate(readPage);
  assert(metrics.frames.length >= 3 && metrics.size[0] > 250 && !metrics.lost, 'Missing WebGL scene in ' + name);
  pages[name] = metrics;
  if (process.env.NBR_PICTURES) {
    await page.screenshot({ path: resolve(process.env.NBR_PICTURES, name + '.png') });
  }
  await page.close();
}

async function scenes() {
  for (const [name, path] of Object.entries({ cover: '/', plans: '/village?plans', town: '/village?town',
    village: '/village' })) {
    for (const layout of [laptop, phone]) {
      const label = name + (layout === laptop ? 'Laptop' : 'Phone');
      table.phase(label);
      const page = await open(layout, table.url + path);
      await drawn(page);
      await delay(1800);
      await collect(page, label);
    }
  }
}

async function build() {
  table.phase('cover');
  const left = await open(laptop, table.url);
  await drawn(left);
  await delay(650);
  table.phase('create');
  await left.getByTestId('start-house-btn').click();
  await left.getByTestId('create-nickname-input').fill('Ruby');
  await left.getByTestId('create-plot-submit').click();
  const invite = await left.getByTestId('pair-link-input').inputValue();
  assert.equal(new URL(invite).origin, table.url);
  await left.getByRole('button', { name: 'Close' }).click();
  table.phase('join');
  const right = await open(phone, invite);
  await right.getByTestId('join-nickname-input').fill('Mint');
  await right.getByTestId('join-claim-btn').tap();
  const both = fn => Promise.all([left, right].map(fn));
  await both(page => page.locator('[data-connection="live"]').waitFor());
  if (mode === 'hosted') await both(page => page.waitForFunction(() => window.readTable.direct));
  await both(drawn);
  await delay(600);
  const hit = (page, id) => page === left ? page.getByTestId(id).click() : page.getByTestId(id).tap();
  if (scenario === 'idle') {
    table.phase('idle');
    await delay(steps * 1000);
  } else {
    for (let step = 1; step <= steps; step++) {
      table.phase('page' + step);
      await both(page => page.getByTestId('book-step').filter({ hasText: 'Step ' + step + ' of 115' }).waitFor());
      await both(page => hit(page, 'pick-brick'));
      if (step % 10 === 1 && step !== 91) await both(page => page.locator('[data-holding="true"]').waitFor());
      await both(page => hit(page, 'place-brick'));
      await both(page => page.getByTestId('place-brick').waitFor({ state: 'detached' }));
    }
    const next = steps === 115 ? 'lights-on-finale-banner' : 'pick-brick';
    await both(page => page.getByTestId(next).waitFor());
  }
  table.phase('settle');
  await delay(2300);
  table.phase('verify');
  const snapshot = await fetch(table.url + '/api/plots/' + new URL(invite).pathname.split('/').pop() + '?slot=A');
  const { plot } = await snapshot.json();
  assert.equal(plot.placedBricks.length, scenario === 'idle' ? 0 : 2 * steps);
  if (steps === 115 && scenario === 'build') assert(plot.lightsOnFinaleTriggered);
  await Promise.all([collect(left, 'laptop'), collect(right, 'phone')]);
}

try {
  browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({
    channel: existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined,
    args: ['--enable-precise-memory-info', ...(engine === 'unlocked'
      ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])],
  });
  settings.version = browser.version();
  if (scenario === 'scenes') await scenes();
  else await build();
  assert.deepEqual(errors, []);
  const rows = table.rows.filter(row => row.phase !== 'verify');
  settings.loadEnd = loadavg();
  if (meter) {
    assert(rows.some(row => row.storage?.bodies), 'Missing storage counters');
    if (scenario === 'build') {
      const saved = rows.reduce((sum, row) => sum + (row.storage?.writes ?? 0), 0);
      assert(saved >= 2 + 2 * steps, 'Missing successful room writes');
    }
  }
  const out = { settings, rows, pages };
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(out) + '\n');
  console.log('Saved', output, rows.length, 'network exchanges');
} finally {
  await browser?.close();
  await table.close();
}
