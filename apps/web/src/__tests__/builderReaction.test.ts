import { expect, it } from 'vitest';
import { builderReactionAge, builderReactionPose } from '../three/builderReaction';

it('uses the receipt clock and expires a reaction at the end of its display window', () => {
  const reaction = { emote: 'wave', createdAtMs: 4000 } as const;
  expect(builderReactionAge(reaction, 3999)).toBeUndefined();
  expect(builderReactionAge(reaction, 4000)).toBe(0);
  expect(builderReactionAge(reaction, 4900)).toBe(.9);
  expect(builderReactionAge(reaction, 7199)).toBeCloseTo(3.199);
  expect(builderReactionAge(reaction, 7200)).toBeUndefined();
  expect(builderReactionAge({ ...reaction, createdAtMs: 4900 }, 4900)).toBe(0);
});

it('raises and swings a mitten for a wave, then returns it to the base pose', () => {
  const rest = builderReactionPose('wave', 0, true);
  const swings = Array.from({ length: 45 }, (_, i) => builderReactionPose('wave', .3 + i * .02, true));
  expect(swings.every(pose => pose.wave > .8 && pose.lift === 0)).toBe(true);
  expect(Math.max(...swings.map(pose => pose.waveSwing))).toBeGreaterThan(.8);
  expect(Math.min(...swings.map(pose => pose.waveSwing))).toBeLessThan(-.8);
  expect(builderReactionPose('wave', 2.5, true)).toEqual(rest);
});

it('gives a cheer two hops with a landing in between', () => {
  const pose = (time: number) => builderReactionPose('cheer', time, true);
  expect(pose(.08).crouch).toBeGreaterThan(0);
  expect(pose(.36).lift).toBeGreaterThan(.25);
  expect(pose(.6).lift).toBe(0);
  expect(pose(.83).lift).toBeGreaterThan(.15);
  expect(pose(1.5)).toEqual(pose(0));
});

it('leaves the body pose to the current action when movement is unavailable', () => {
  const rest = builderReactionPose('wave', 0, true);
  expect(builderReactionPose('wave', .5, false)).toEqual(rest);
  expect(builderReactionPose('cheer', .36, false)).toEqual(rest);
  for (const emote of ['sparkle', 'heart', 'cocoa'] as const) {
    expect(builderReactionPose(emote, .5, true)).toEqual(rest);
  }
});
