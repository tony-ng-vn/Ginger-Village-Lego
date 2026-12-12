import { expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { porchFrame } from '../three/coords';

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
