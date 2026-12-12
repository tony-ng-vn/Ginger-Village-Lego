import { expect, it } from 'vitest';
import { SnowTrail } from '../three/snowTrail';

it('leaves alternating prints only when a boot meets fresh snow', () => {
  const trail = new SnowTrail();
  const at = (x: number, z: number, y = .02) => ({ x, y, z });
  trail.step(at(0, 6), 0, 1, .95, 1);
  trail.step(at(0, 6.1), 0, 1, .91, 1.02);
  trail.step(at(0, 6.15), 0, 1, .4, 1.1);
  expect(trail.prints).toHaveLength(1);
  trail.step(at(0, 6.7), 0, 1, -.91, 1.4);
  expect(trail.prints).toHaveLength(2);
  expect(trail.prints[0]!.x * trail.prints[1]!.x).toBeLessThan(0);
  trail.step(at(0, 3), 0, 1, .96, 1.9);
  trail.step(at(0, 5, 1.2), 0, 1, -.97, 2.3);
  expect(trail.prints).toHaveLength(2);
  trail.step(at(0, 6), 0, 1, 0, 6.9);
  expect(trail.prints).toHaveLength(0);
});

it('bounds the number of marks on a long walk and clears them for a new view', () => {
  const trail = new SnowTrail();
  for (let i = 0; i < 40; i++) {
    trail.step({ x: i % 2, y: .02, z: 6 }, Math.PI / 2, 1, i % 2 ? .95 : -.95, i * .07);
  }
  expect(trail.prints.length).toBeGreaterThan(1);
  expect(trail.prints.length).toBeLessThanOrEqual(8);
  trail.reset();
  expect(trail.prints).toHaveLength(0);
});
