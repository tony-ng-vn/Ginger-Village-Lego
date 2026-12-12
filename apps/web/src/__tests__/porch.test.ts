import { expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { bookView, frameBook, homecomingPose, porchFrame, postcardCamera } from '../three/coords';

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

it.each([
  [320, 568, 71, 379],
  [390, 844, 72, 650],
  [568, 320, 62, 192],
  [844, 390, 62, 263],
  [1280, 900, 71, 742],
] as const)('keeps the yard above the decoration book at %ix%i', (width, height, top, bottom) => {
  const camera = new PerspectiveCamera(40, width / height, .4, 180);
  const view = bookView(5, width, height, { top, bottom });
  frameBook(camera, view, false, width, height);
  camera.updateMatrixWorld();
  for (const x of [-8, 8]) {
    for (const z of [-8, 8]) {
      const corner = new Vector3(x, 0, z).project(camera);
      expect(Math.abs(corner.x)).toBeLessThan(.99);
      expect((1 - corner.y) * height / 2).toBeLessThan(bottom - 4);
    }
  }
  const chimney = new Vector3(2.5, 10.4, -2.5).project(camera);
  expect((1 - chimney.y) * height / 2).toBeGreaterThan(top + 3);
});

it('prints both corners of the garden and leaves room for the chimney smoke', () => {
  const camera = postcardCamera([]);
  for (const x of [-8, 8]) {
    const corner = new Vector3(x, 0, 8).project(camera);
    expect(Math.abs(corner.x)).toBeLessThan(.97);
    expect(corner.y).toBeGreaterThan(-.95);
  }
  expect(new Vector3(2.5, 12.4, -2).project(camera).y).toBeLessThan(.99);
  const feet = new Vector3(0, 0, 4.8).project(camera);
  const hat = new Vector3(0, 1.65, 4.8).project(camera);
  expect(hat.y - feet.y).toBeGreaterThan(.21);
});

it('backs up for the last possible brick on a tower by the front fence', () => {
  const camera = postcardCamera([{
    brickKind: 'roof_beam', grid: { x: 15, y: 11, z: 12 }, rotation: 90,
  }]);
  const stud = new Vector3(8, 12.15, 8).project(camera);
  expect(stud.y).toBeLessThan(.97);
  expect(stud.x).toBeLessThan(.97);
});

it.each([[320, 568, 71, 307], [390, 844, 71, 630], [844, 390, 60, 245], [1280, 840, 71, 606]])(
  'frames the tallest roof and both builders at %ix%i', (width, height, top, bottom) => {
    const camera = new PerspectiveCamera(40, width / height, .4, 180);
    const start = bookView(5, width, height, undefined, true);
    for (const time of [0, 4, 7]) {
      const view = porchFrame(start.distance, width, height, { top, bottom }, time, true);
      frameBook(camera, { ...start, ...view }, false, width, height);
      camera.updateMatrixWorld();
      for (const x of [-4, 4]) {
        for (const corner of [new Vector3(x, 16.9, -3), new Vector3(x, 0, 7.15)]) {
          const pixel = (1 - corner.project(camera).y) * height / 2;
          expect(pixel).toBeGreaterThan(top);
          expect(pixel).toBeLessThan(bottom);
        }
      }
    }
  });

it('prints the balloon and both sides of the yard on one postcard', () => {
  const camera = postcardCamera([{ brickId: 'house-balloon-brk', brickKind: 'butter_brick',
    grid: { x: 4, y: 0, z: 4 }, rotation: 0 }]);
  expect(new Vector3(0, 17, -2).project(camera).y).toBeLessThan(.98);
  expect(new Vector3(8, 0, 8).project(camera).y).toBeGreaterThan(-.98);
});
