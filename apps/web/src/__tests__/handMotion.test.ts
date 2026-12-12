import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { followHand } from '../three/handMotion';

it('rounds the corner of a drag and never plays overlapping samples backwards', () => {
  const follow = followHand();
  const position = new Vector3();
  const first = [[1, 2, 0], [2, 2, 0], [2, 2, 1]] as const;
  follow(position, first, 0, false);
  follow(position, first, 65, false);
  expect(position.x).toBeGreaterThan(1.5);
  expect(position.z).toBeLessThan(0.5);
  follow(position, first, 150, false);
  expect(position.toArray()).toEqual([2, 2, 1]);
  const next = [...first, [2, 2, 2], [2, 2, 3]] as const;
  follow(position, next, 155, false);
  follow(position, next, 194, false);
  expect(position.z).toBeGreaterThan(1);
  expect(position.x).toBe(2);
  follow(position, next, 195, true);
  expect(position.toArray()).toEqual([2, 2, 3]);
});
