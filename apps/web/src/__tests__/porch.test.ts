import { expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { bookView, frameBook, homecomingPose, porchFrame } from '../three/coords';

it('brings the pair closer and holds the last shot once they reach the door', () => {
  const start = bookView(5, 390, 844);
  const view = (time: number) => porchFrame(start.distance, 390, 844, { top: 71, bottom: 632 }, time);
  expect(view(0)).toEqual(view(2));
  expect(view(7).distance).toBeLessThan(view(0).distance * .86);
  expect(view(7)).toEqual(view(10));
});

it.each([
  [320, 568, 71, 338],
  [320, 568, 71, 275],
  [375, 620, 71, 369],
  [390, 844, 71, 632],
  [568, 320, 62, 205],
  [667, 375, 62, 277],
  [1280, 800, 71, 549],
] as const)('keeps the whole walk between the nameplate and the greeting at %ix%i with bounds %i to %i',
  (width, height, top, bottom) => {
    const camera = new PerspectiveCamera(40, width / height, .4, 180);
    const start = bookView(5, width, height);
    const check = (point: Vector3, t: number) => {
      const label = point.toArray().join(',') + ' at ' + t;
      point.project(camera);
      const y = (1 - point.y) * height / 2;
      expect(y, label).toBeGreaterThan(top + 4);
      expect(y, label).toBeLessThan(bottom - 6);
      expect(Math.abs(point.x), label).toBeLessThan(.98);
    };
    for (let tick = 0; tick <= 70; tick++) {
      const t = tick / 10;
      const pose = porchFrame(start.distance, width, height, { top, bottom }, t);
      frameBook(camera, { ...start, ...pose }, false, width, height);
      camera.updateMatrixWorld();
      check(new Vector3(2.5, 10.4, -2.5), t);
      for (const side of [-1, 1]) {
        const { x, z } = homecomingPose(t, side);
        check(new Vector3(x + side * .25, 0, z + .25), t);
        check(new Vector3(x + side * .55, 1.6, z), t);
      }
    }
  });
