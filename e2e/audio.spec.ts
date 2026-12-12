import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { assertWebGLCanvasRendered } from './helpers';

test('the first gesture loads a smaller recording with every original sample', async ({ page }) => {
  const recordings: string[] = [];
  page.on('request', req => {
    if (req.resourceType() === 'fetch' && req.url().includes('brick-foley')) recordings.push(req.url());
  });
  await page.goto('/');
  await page.getByTestId('start-house-btn').waitFor();
  expect(recordings).toEqual([]);
  const loaded = page.waitForResponse(res => recordings.includes(res.url()));
  await page.getByTestId('start-house-btn').click();
  const bytes = await (await loaded).body();
  const master = readFileSync('apps/web/src/assets/brick-foley.wav');
  const offset = master.indexOf('data') + 8;
  expect(bytes.length).toBeLessThan(master.length / 2);

  const actual = await page.evaluate(async data => {
    const ctx = new OfflineAudioContext(1, 1, 44100);
    const bank = await ctx.decodeAudioData(Uint8Array.from(atob(data), ch => ch.charCodeAt(0)).buffer);
    const pcm = Int16Array.from(bank.getChannelData(0), value => Math.round(value * 32768));
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', pcm.buffer)));
  }, bytes.toString('base64'));
  const original = master.subarray(offset, offset + master.readUInt32LE(offset - 4));
  expect(actual).toEqual(Array.from(createHash('sha256').update(original).digest()));
  expect(recordings).toHaveLength(1);
});

test('mute cuts off the doorbell before its second note, even after a quick unmute', async ({ page }) => {
  await page.addInitScript(() => {
    // Listen to the final mix without recording the microphone or system audio.
    const connect = AudioNode.prototype.connect;
    let meter: AnalyserNode | undefined;
    let start = 0;
    AudioNode.prototype.connect = function (this: AudioNode, target: AudioNode | AudioParam, ...args: number[]) {
      if (target === this.context.destination) {
        if (!meter) {
          meter = this.context.createAnalyser();
          start = this.context.currentTime;
        }
        Reflect.apply(connect, this, [meter]);
      }
      return Reflect.apply(connect, this, [target, ...args]);
    } as typeof connect;
    function peak() {
      if (!meter) return 0;
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      return Math.max(...samples.map(Math.abs));
    }
    Object.assign(window, { peak, elapsed: () => meter ? meter.context.currentTime - start : Infinity });
  });
  await page.goto('/village');
  // The first shader compilation can block the page longer than the first note.
  await assertWebGLCanvasRendered(page);
  await page.getByTestId('doorbell-btn').click();
  const mute = page.getByTestId('audio-toggle');
  // Act on the first audible frame without a second browser round trip.
  const mutedAt = await mute.evaluate(async button => {
    while (Reflect.get(window, 'peak')() <= .01 && Reflect.get(window, 'elapsed')() < .22) {
      await new Promise(requestAnimationFrame);
    }
    if (Reflect.get(window, 'peak')() <= .01) throw new Error('No first doorbell note');
    (button as HTMLElement).click();
    return Reflect.get(window, 'elapsed')();
  }, undefined, { timeout: 1800 });
  expect(mutedAt).toBeLessThan(.22);
  await expect(mute).toHaveAccessibleName('Unmute audio');
  await mute.click();
  await expect(mute).toHaveAccessibleName('Mute audio');
  // The second note starts 220 ms after the first, well past a short fade.
  const tail = await page.evaluate(async () => {
    const start = performance.now();
    let peak = 0;
    while (performance.now() - start < 340) {
      await new Promise(requestAnimationFrame);
      if (performance.now() - start > 55) peak = Math.max(peak, Reflect.get(window, 'peak')());
    }
    return peak;
  });
  expect(tail).toBeLessThan(.0005);
});
