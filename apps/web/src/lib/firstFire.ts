const SAMPLE_RATE = 24000;
const DURATION = 0.46;
const EMBERS = [
  [0.132, 0.024, 2500, 0.058],
  [0.217, 0.019, 1850, 0.044],
  [0.338, 0.022, 2950, 0.033],
] as const;

function filterStep(hz: number): number {
  return 1 - Math.exp(-2 * Math.PI * hz / SAMPLE_RATE);
}

export function createFirstFireBuffer(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.round(DURATION * SAMPLE_RATE), SAMPLE_RATE);
  const samples = buffer.getChannelData(0);
  let seed = 0x34fa702d;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x80000000 - 1;
  }

  // Roll off the rumble and the hiss, then give the snaps room before the swell.
  const rumbleStep = filterStep(115);
  const airStep = filterStep(610);
  const attack = 0.112;
  let rumble = 0;
  let air = 0;
  let softAir = 0;
  for (let i = 0; i < samples.length; i++) {
    const time = i / SAMPLE_RATE;
    const dry = noise();
    rumble += (dry - rumble) * rumbleStep;
    air += (dry - rumble - air) * airStep;
    softAir += (air - softAir) * airStep;
    const rise = Math.min(1, time / attack);
    const fade = Math.min(1, (DURATION - time) / (DURATION - attack));
    samples[i] = 0.14 * softAir * (rise * fade) ** 2;
  }

  // Uneven timing and bandwidth keep the tiny cracks from sounding like snaps.
  const emberLowStep = filterStep(720);
  const emberAttackFrames = Math.round(0.0015 * SAMPLE_RATE);
  for (const [time, duration, cutoff, level] of EMBERS) {
    const start = Math.round(time * SAMPLE_RATE);
    const frames = Math.round(duration * SAMPLE_RATE);
    const emberHighStep = filterStep(cutoff);
    let low = 0;
    let mid = 0;
    let tick = 0;
    for (let i = 0; i < frames; i++) {
      const dry = noise();
      low += (dry - low) * emberLowStep;
      mid += (dry - low - mid) * emberHighStep;
      tick += (mid - tick) * emberHighStep;
      const rise = Math.min(1, i / emberAttackFrames);
      const fade = 1 - i / frames;
      samples[start + i] = samples[start + i]! + level * tick * rise ** 2 * fade ** 3;
    }
  }

  return buffer;
}
