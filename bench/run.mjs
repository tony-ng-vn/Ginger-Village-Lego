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
const phones = process.env.NBR_PHONES === '1';
if (phones) assert(scenario !== 'scenes', 'Scenes always include a phone and a laptop');
const drag = process.env.NBR_DRAG === '1';
if (drag) assert(scenario === 'build' && engine === 'chrome', 'Dragging needs a Chrome build run');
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
const settings = { ...(phones && { phones }), drag, mode, scenario, steps, engine, rtt, platform: platform(), arch: arch(), cpu: cpus()[0]?.model,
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
  await page.addInitScript(observe, { relay, drag });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return page;
}

async function drawn(page) {
  await page.waitForFunction(() => window.readTable.frames.length >= 3);
}

async function collect(page, name) {
  const metrics = await page.evaluate(readPage);
  assert(metrics.frames.length >= 3 && metrics.size[0] > 250 && !metrics.lost, 'Missing WebGL scene in ' + name);
  if (phones && scenario === 'build') {
    assert.deepEqual(metrics.inputs, { touch: steps }, 'Expected a real touch pickup on every page in ' + name);
  }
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

// Both gestures go through the browsers' input stacks and the game's hit test.
async function dragHands(left, right) {
  async function finger(page) {
    const touch = await page.context().newCDPSession(page);
    return (type, point) => touch.send('Input.dispatchTouchEvent', {
      type, touchPoints: point ? [{ ...point, id: 0 }] : [],
    });
  }
  const host = phones && await finger(left);
  const guest = await finger(right);
  async function center(locator) {
    const rect = await locator.boundingBox();
    assert(rect, 'No active brick');
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }
  async function move(page) {
    const moveFinger = page === left ? host : guest;
    const pickup = page.getByTestId('pick-brick');
    const spot = page.getByTestId('place-brick');
    const start = await center(pickup);
    if (!moveFinger) {
      await left.mouse.move(start.x, start.y);
      await left.mouse.down();
    } else await moveFinger('touchStart', start);
    await spot.waitFor();
    const goal = await center(spot);
    for (let i = 1; i <= 24; i++) {
      const t = i / 24;
      const x = start.x + (goal.x - start.x) * t + Math.sin(t * Math.PI) * (moveFinger ? 56 : -110);
      const y = start.y + (goal.y - start.y) * t;
      if (!moveFinger) await left.mouse.move(x, y);
      else await moveFinger('touchMove', { x, y });
    }
    // Track the spot if the camera moved with the new page during the drag.
    for (let i = 0; i < 4; i++) {
      const { x, y } = await center(spot);
      if (!moveFinger) await left.mouse.move(x, y);
      else await moveFinger('touchMove', { x, y });
      if (await spot.getAttribute('data-aligned') === 'true') return;
      await page.evaluate(() => new Promise(requestAnimationFrame));
    }
    throw new Error('The piece did not align on ' + (page === left ? 'the host' : 'the guest'));
  }
  return {
    move,
    release: () => Promise.all([host ? host('touchEnd') : left.mouse.up(), guest('touchEnd')]),
  };
}

async function build() {
  table.phase('cover');
  const left = await open(phones ? phone : laptop, table.url);
  const press = (page, button) => page === left && !phones ? button.click() : button.tap();
  const hit = (page, id) => press(page, page.getByTestId(id));
  await drawn(left);
  await delay(650);
  table.phase('create');
  await hit(left, 'start-house-btn');
  await left.getByTestId('create-nickname-input').fill('Ruby');
  await hit(left, 'create-plot-submit');
  const invite = await left.getByTestId('pair-link-input').inputValue();
  assert.equal(new URL(invite).origin, table.url);
  await press(left, left.getByRole('button', { name: 'Close' }));
  table.phase('join');
  const right = await open(phone, invite);
  await right.getByTestId('join-nickname-input').fill('Mint');
  await right.getByTestId('join-claim-btn').tap();
  const both = fn => Promise.all([left, right].map(fn));
  await both(page => page.locator('[data-connection="live"]').waitFor());
  if (mode === 'hosted') await both(page => page.waitForFunction(() => window.readTable.direct));
  await both(drawn);
  await delay(600);
  const hands = drag && await dragHands(left, right);
  if (scenario === 'idle') {
    table.phase('idle');
    await delay(steps * 1000);
  } else {
    for (let step = 1; step <= steps; step++) {
      table.phase('page' + step);
      await both(page => page.getByTestId('book-step').filter({ hasText: 'Step ' + step + ' of 115' }).waitFor());
      if (hands) await both(hands.move);
      else await both(page => hit(page, 'pick-brick'));
      if (step % 10 === 1 && step !== 91) await both(page => page.locator('[data-holding="true"]').waitFor());
      if (hands) await hands.release();
      else await both(page => hit(page, 'place-brick'));
      await both(page => page.getByTestId('place-brick').waitFor({ state: 'detached' }));
    }
    const next = steps === 115 ? 'lights-on-finale-banner' : 'pick-brick';
    await both(page => page.getByTestId(next).waitFor());
  }
  table.phase('settle');
  await delay(2300);
  table.phase('verify');
  const snapshot = await left.request.get(table.url + '/api/plots/' + new URL(invite).pathname.split('/').pop() + '?slot=A');
  assert.equal(snapshot.status(), 200);
  const { plot } = await snapshot.json();
  assert.equal(plot.placedBricks.length, scenario === 'idle' ? 0 : 2 * steps);
  if (steps === 115 && scenario === 'build') assert(plot.lightsOnFinaleTriggered);
  await Promise.all([collect(left, phones ? 'hostPhone' : 'laptop'), collect(right, 'phone')]);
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
