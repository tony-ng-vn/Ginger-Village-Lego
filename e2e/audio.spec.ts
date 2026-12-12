import { expect, test } from '@playwright/test';
import { assertWebGLCanvasRendered } from './helpers';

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
