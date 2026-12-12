import { expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { bookView, frameBook, homecomingPose, porchFrame } from '../three/coords';

it('brings the pair closer without cutting off the roof or hiding them behind the book', () => {
  for (const [width, height] of [[390, 844], [1280, 800], [844, 390]] as const) {
    const eye = new PerspectiveCamera(40, width / height, .4, 180);
    const start = Math.max(29, 23.5 * height / width, 20 / (1 - (height < 560 ? 135 : 232) / height));
    eye.setViewOffset(width, height, 0, Math.min(54, height * .064), width, height);
    const target = new Vector3(0, 3.29, 0);
    const pose = porchFrame(start, width, height);
    expect(pose.distance).toBeLessThanOrEqual(start);
    if (height > width) expect(pose.distance).toBeLessThan(start * .86);
    eye.position.setFromSphericalCoords(pose.distance, Math.PI / 2 - pose.pitch, pose.yaw).add(target);
    eye.lookAt(target);
    eye.updateMatrixWorld();
    const roof = new Vector3(2.5, 10.2, -2).project(eye);
    const feet = new Vector3(.46, 0, 4.8).project(eye);
    expect((1 - roof.y) * height / 2).toBeGreaterThan(25);
    expect((1 - feet.y) * height / 2).toBeLessThan(height - (height < 560 ? 110 : 194));
  }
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
