import { expect, test } from '@playwright/test';

test('mute cuts off the doorbell before its second note, even after a quick unmute', async ({ page }) => {
  await page.addInitScript(() => {
    // Listen to the final mix without recording the microphone or system audio.
    const connect = AudioNode.prototype.connect;
    let meter: AnalyserNode | undefined;
    AudioNode.prototype.connect = function (this: AudioNode, target: AudioNode | AudioParam, ...args: number[]) {
      if (target === this.context.destination) {
        meter ??= this.context.createAnalyser();
        Reflect.apply(connect, this, [meter]);
      }
      return Reflect.apply(connect, this, [target, ...args]);
    } as typeof connect;
    Object.assign(window, { peak: () => {
      if (!meter) return 0;
      const samples = new Float32Array(512);
      meter.getFloatTimeDomainData(samples);
      return Math.max(...samples.map(Math.abs));
    } });
  });
  await page.goto('/village');
  await page.getByTestId('doorbell-btn').click();
  await page.waitForFunction(() => Reflect.get(window, 'peak')() > .01, undefined, { timeout: 1800 });
  const mute = page.getByTestId('audio-toggle');
  await mute.click();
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
