import { expect, it } from 'vitest';
import { builderAt, station } from '../three/builderWalk';
import { opening, openingFrame } from '../three/opening';

it('brings both halves together before the window shines and never swaps them', () => {
  const before = opening(0, false);
  const atRest = opening(5, false);
  expect(before.glow).toBe(0);
  expect(before.left.position.x).toBeLessThan(-1);
  expect(atRest.glow).toBe(1);
  expect(atRest.left.position.x).toBeCloseTo(-atRest.scale);
  expect(atRest.right.position.x).toBeCloseTo(atRest.scale);
  expect(atRest.left.position.y).toEqual(atRest.right.position.y);
  for (let i = 0; i < 120; i++) {
    const pose = opening(i / 10, false);
    if (pose.glow > 0) {
      expect(pose.right.position.x - pose.left.position.x).toBeCloseTo(2 * pose.scale);
    }
    expect(pose.left.position.x).toBeLessThan(pose.right.position.x);
  }
});

it('holds the lit pose for reduced motion and loops without a jump', () => {
  expect(opening(2, true)).toEqual(opening(11, true));
  expect(opening(0, true).glow).toBe(1);
  expect(opening(0, false)).toEqual(opening(12, false));
});

it('keeps both builders inside the cover above the start button', () => {
  for (const [width, height] of [[320, 568], [390, 844], [834, 1194], [844, 390], [1440, 900], [2120, 780]] as const) {
    const { center, zoom, floor } = openingFrame(width, height);
    for (const side of [-1, 1]) {
      for (const t of [0, 1.5, 3, 5, 10]) {
        const pair = opening(t, false);
        const feet = builderAt(side < 0 ? pair.left : pair.right, station(side, false, false, false));
        const edge = center + (feet.x + side) * zoom;
        expect(edge).toBeLessThan(width);
        expect(edge).toBeGreaterThan(0);
        if (width < height) expect(height - floor).toBeGreaterThanOrEqual(118);
        else expect(center + (feet.x - 1) * zoom).toBeGreaterThan(width * .4);
      }
    }
  }
});
