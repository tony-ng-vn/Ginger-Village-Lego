import { recordedTake } from './brickFeedback';

const PICKUP_TAKES = 4;
const SNAP_TAKES = 6;

function ease(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function peak(samples: Float32Array): number {
  return samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
}

function liftBrush(samples: Float32Array, sampleRate: number): Float32Array {
  // This stretch of the third pickup is the quiet scrape between two knocks.
  const start = Math.round((recordedTake('pickup', 2, 2).offset + 0.043) * sampleRate);
  const brush = new Float32Array(Math.round(0.076 * sampleRate));
  const highPass = 1 - Math.exp(-2 * Math.PI * 650 / sampleRate);
  const lowPass = 1 - Math.exp(-2 * Math.PI * 3200 / sampleRate);
  let low = 0;
  let band = 0;
  for (let frame = 0; frame < brush.length; frame++) {
    const left = start + Math.floor(frame / 2);
    const first = samples[left] ?? 0;
    const sample = first + (frame % 2) * 0.5 * ((samples[left + 1] ?? 0) - first);
    low += (sample - low) * highPass;
    band += (sample - low - band) * lowPass;
    brush[frame] = band * Math.sin(Math.PI * frame / brush.length) ** 2;
  }
  const level = peak(brush);
  return level ? brush.map(sample => sample * 0.04 / level) : brush;
}

function cutFrames(samples: Float32Array, sampleRate: number, take: ReturnType<typeof recordedTake>) {
  return samples.subarray(
    Math.round(take.offset * sampleRate),
    Math.round((take.offset + take.duration) * sampleRate),
  );
}

function shapePickup(cut: Float32Array, sampleRate: number, brush: Float32Array): void {
  const brushStart = Math.round(0.024 * sampleRate);
  const attack = peak(cut.subarray(0, Math.round(0.028 * sampleRate)));
  const level = attack ? Math.min(1.3, 0.56 / attack) : 1;

  for (let frame = 0; frame < cut.length; frame++) {
    const seconds = frame / sampleRate;
    const release = 1 - 0.64 * ease((seconds - 0.012) / 0.034);
    const end = 1 - ease((seconds - 0.115) / 0.023);
    cut[frame] = cut[frame]! * level * release * end + (brush[frame - brushStart] ?? 0);
  }
}

function shapeSnap(cut: Float32Array, sampleRate: number, clickSeconds: number): void {
  const originalPeak = peak(cut);
  if (!originalPeak) return;
  const level = 0.54 / originalPeak;
  for (let frame = 0; frame < cut.length; frame++) {
    const fromClick = frame / sampleRate - clickSeconds;
    const shoulder = fromClick < 0 ? 0.009 : 0.015;
    // Keep the recorded click in place and soften the knocks on either side.
    const edge = ease((Math.abs(fromClick) - 0.004) / shoulder);
    cut[frame] = cut[frame]! * level * (1 - 0.42 * edge);
  }
}

// Shape the decoded bank once so a lift or a snap still plays as a single cut.
export function shapeBrickFoley(samples: Float32Array, sampleRate: number): void {
  const brush = liftBrush(samples, sampleRate);
  for (let index = 0; index < PICKUP_TAKES; index++) {
    const take = recordedTake('pickup', index, 2);
    shapePickup(cutFrames(samples, sampleRate, take), sampleRate, brush);
  }
  for (let index = 0; index < SNAP_TAKES; index++) {
    const take = recordedTake('snap', index, 2);
    shapeSnap(cutFrames(samples, sampleRate, take), sampleRate, take.lockMs / 1000);
  }
}
