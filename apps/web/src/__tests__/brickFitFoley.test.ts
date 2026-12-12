// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { recordedTake, type Contact } from '../lib/brickFeedback';
import { shapeBrickFoley } from '../lib/brickFoley';

const wav = readFileSync('src/assets/brick-foley.wav');
const sampleRate = wav.readUInt32LE(24);
const pcmStart = wav.indexOf('data') + 8;
const bank = Float32Array.from(
  { length: wav.readUInt32LE(pcmStart - 4) / 2 },
  (_, frame) => wav.readInt16LE(pcmStart + frame * 2) / 32768,
);
shapeBrickFoley(bank, sampleRate);

const frameAt = (ms: number) => Math.round(ms * sampleRate / 1000);
const energy = (samples: Float32Array) => samples.reduce((sum, sample) => sum + sample ** 2, 0);
const peak = (samples: Float32Array) => samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);

function play(kind: Contact, variant: number): Float32Array {
  const { offset, duration, rate, gain } = recordedTake(kind, variant, 2);
  const first = frameAt(offset * 1000);
  const cut = bank.subarray(first, frameAt((offset + duration) * 1000));
  return Float32Array.from({ length: Math.floor(cut.length / rate) }, (_, frame) => {
    const position = frame * rate;
    const left = Math.floor(position);
    const sample = cut[left]!;
    return (sample + (position - left) * ((cut[left + 1] ?? 0) - sample)) * gain;
  });
}

// A rough small-speaker band for comparing cues, independent of the bank shaping.
function speakerBand(samples: Float32Array, bottom = 500): Float32Array {
  const highPass = 1 - Math.exp(-2 * Math.PI * bottom / sampleRate);
  const lowPass = 1 - Math.exp(-2 * Math.PI * 4500 / sampleRate);
  let low = 0;
  let band = 0;
  return samples.map(sample => {
    low += (sample - low) * highPass;
    band += (sample - low - band) * lowPass;
    return band;
  });
}

function loudestTwoMs(samples: Float32Array): number {
  const length = frameAt(2);
  let loudest = 0;
  for (let first = 0; first + length <= frameAt(48); first++) {
    loudest = Math.max(loudest, energy(samples.subarray(first, first + length)));
  }
  return loudest;
}

it.each(['align', 'miss'] as const)('keeps three %s takes in the original fit slots', kind => {
  for (let variant = 0; variant < 3; variant++) {
    const take = recordedTake(kind, variant, 2);
    expect(take.offset).toBeCloseTo([1.4, 1.54, 1.68][variant]!, 8);
    expect(take.duration).toBe(0.14);
    expect(recordedTake(kind, variant + 3, 2)).toEqual(take);
  }
});

it.each([0, 1, 2])('sounds like a brief tap on align and a lower graze on miss for fit take %i', variant => {
  const align = play('align', variant);
  const miss = play('miss', variant);
  const alignBand = speakerBand(align);
  const missBand = speakerBand(miss);
  const alignEnergy = energy(alignBand);
  const missEnergy = energy(missBand);

  expect(energy(alignBand.subarray(0, frameAt(9)))).toBeGreaterThan(alignEnergy * 0.8);
  expect(energy(alignBand.subarray(frameAt(16)))).toBeLessThan(alignEnergy * 0.01);
  expect(energy(missBand.subarray(0, frameAt(8)))).toBeLessThan(missEnergy * 0.2);
  expect(energy(missBand.subarray(frameAt(16)))).toBeGreaterThan(missEnergy * 0.4);
  expect(energy(missBand.subarray(frameAt(48)))).toBeLessThan(missEnergy * 0.01);
  expect(loudestTwoMs(missBand)).toBeLessThan(missEnergy * 0.3);

  const alignBrightness = energy(speakerBand(align, 2200)) / alignEnergy;
  const missBrightness = energy(speakerBand(miss, 2200)) / missEnergy;
  expect(missBrightness).toBeLessThan(alignBrightness * 0.8);
});

it('keeps fit cues near pickup in the small-speaker band and below the snap peaks', () => {
  const quietestPickup = Math.min(...[0, 1, 2, 3].map(variant =>
    energy(speakerBand(play('pickup', variant)).subarray(0, frameAt(80))),
  ));
  const quietestSnap = Math.min(...[0, 1, 2, 3, 4, 5].map(variant => peak(play('snap', variant))));
  for (let variant = 0; variant < 3; variant++) {
    const align = play('align', variant);
    const miss = play('miss', variant);
    expect(peak(align)).toBeLessThan(quietestSnap * 0.4);
    expect(peak(miss)).toBeLessThan(peak(align) * 0.7);
    for (const cue of [align, miss]) {
      expect(energy(speakerBand(cue).subarray(0, frameAt(80)))).toBeGreaterThan(quietestPickup * 10 ** (-8 / 10));
    }
  }
});
