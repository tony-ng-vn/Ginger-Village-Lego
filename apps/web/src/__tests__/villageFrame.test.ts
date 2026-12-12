import { expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import * as coords from '../three/coords';

it.each([
  [320, 568, 65, 370],
  [390, 844, 65, 655],
  [740, 360, 55, 245],
  [1280, 800, 64, 648],
] as const)('frames the chimney and front yard between the controls at %ix%i', (width, height, top, bottom) => {
  const camera = new PerspectiveCamera(40, width / height, 0.5, 200);
  const target = new Vector3(0, 3.7, 0.5);
  coords.frameVillage(camera, target, width, height, top, bottom);
  camera.updateMatrixWorld();
  for (const yaw of [-0.14, 0.14]) {
    for (const x of [-1, 1]) {
      for (const corner of [[4, 10.4, -4], [5, 6, 4], [7, 0, 6.5], [5, 0, 7.5]] as const) {
        const [u, y, z] = corner;
        const p = new Vector3(u * x, y, z).applyAxisAngle(new Vector3(0, 1, 0), yaw).project(camera);
        expect(Math.abs(p.x)).toBeLessThan(1);
        const screenY = (1 - p.y) * height / 2;
        expect(screenY).toBeGreaterThan(top);
        expect(screenY).toBeLessThan(bottom);
      }
    }
  }
});
