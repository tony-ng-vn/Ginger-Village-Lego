const SAMPLE_RATE = 24000;
export const snowStepSeconds = 0.112;
export const snowStepTakeCount = 4;
const TAKE_FRAMES = Math.round(snowStepSeconds * SAMPLE_RATE);

// Offset, length, cutoff, and weight of little pockets giving way underfoot.
const GRAINS = [
  [10, 12, 2200, 0.42],
  [19, 11, 2650, 0.74],
  [26, 10, 2850, 0.64],
  [35, 13, 2380, 0.88],
  [49, 12, 2120, 0.52],
  [63, 11, 1840, 0.32],
  [77, 12, 1690, 0.17],
] as const;

function filterStep(hz: number): number {
  return 1 - Math.exp(-2 * Math.PI * hz / SAMPLE_RATE);
}

export function createSnowStepBank(ctx: BaseAudioContext): AudioBuffer {
  const bank = ctx.createBuffer(1, TAKE_FRAMES * snowStepTakeCount, SAMPLE_RATE);
  const samples = bank.getChannelData(0);
  let seed = 0x5466a79b;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x80000000 - 1;
  }

  const bodyHighPass = filterStep(280);
  const bodyLowPass = filterStep(1050);
  const grainHighPass = filterStep(900);
  for (let take = 0; take < snowStepTakeCount; take++) {
    const start = take * TAKE_FRAMES;
    const cut = samples.subarray(start, start + TAKE_FRAMES);
    const press = 0.20 + 0.025 * noise();
    let low = 0;
    let mid = 0;
    let body = 0;
    // The soft pressure rises into the crunch and falls away on dry snow.
    for (let frame = 0; frame < cut.length; frame++) {
      const dry = noise();
      low += (dry - low) * bodyHighPass;
      mid += (dry - low - mid) * bodyLowPass;
      body += (mid - body) * bodyLowPass;
      const progress = frame / cut.length;
      const pressure = Math.min(progress / press, (1 - progress) / (1 - press));
      cut[frame] = 0.43 * body * pressure ** 3;
    }

    // Keep the grains in the midrange so the texture carries on small speakers.
    for (const [offsetMs, lengthMs, cutoff, weight] of GRAINS) {
      const offset = Math.round((offsetMs + 3.5 * noise()) * SAMPLE_RATE / 1000);
      const frames = Math.round((lengthMs + 2 * noise()) * SAMPLE_RATE / 1000);
      const lowPass = filterStep(cutoff * (1 + 0.12 * noise()));
      let low = 0;
      let band = 0;
      let soft = 0;
      let grain = 0;
      for (let frame = 0; frame < frames; frame++) {
        const dry = noise();
        low += (dry - low) * grainHighPass;
        band += (dry - low - band) * lowPass;
        soft += (band - soft) * lowPass;
        grain += (soft - grain) * lowPass;
        const envelope = Math.sin(Math.PI * frame / frames) ** 2;
        cut[offset + frame] = cut[offset + frame]! + grain * weight * envelope;
      }
    }

    const peak = cut.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
    const level = (0.020 + 0.002 * noise()) / peak;
    for (let frame = 0; frame < cut.length; frame++) cut[frame] = cut[frame]! * level;
  }

  return bank;
}
