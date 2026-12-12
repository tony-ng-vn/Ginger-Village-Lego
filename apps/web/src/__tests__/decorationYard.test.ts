import { expect, it } from 'vitest';
import { Ray, Vector3 } from 'three';
import type { PlacedBrick } from '@gingerbread/domain';
import { decorationYard } from '../three/decorationYard';

const base: PlacedBrick = {
  brickId: 'base', brickKind: 'butter_brick', targetId: null, placedAtSeq: 1,
  placedBy: 'B', layer: 'exterior', grid: { x: 3, y: 0, z: 4 }, rotation: 0, colorVariant: 'classic_gingerbread',
};

function above(x: number, z: number) {
  return new Ray(new Vector3(x - 8, 18, z - 8), new Vector3(0, -1, 0));
}

it('stacks on the first exposed stud in the camera ray and checks neighboring pieces', () => {
  const blocker: PlacedBrick = { ...base, brickKind: 'gift_pile', brickId: 'gift', grid: { x: 3, y: 0, z: 5 } };
  const spot = decorationYard([base, blocker], false);
  const front = new Ray(new Vector3(-3.3, 2, -1.5), new Vector3(0, -1, -1).normalize());
  expect(spot(front, 'butter_brick', 0)).toEqual({ grid: { x: 3, y: 1, z: 4 }, inside: true });
  expect(spot(above(3.5, 4.9), 'butter_brick', 90)?.blocked).toBe('taken');
  expect(spot(above(3.5, 5.5), 'icing_square', 0)?.blocked).toBe('taken');
});

it('fits a rotated brick at the edge but never places a release outside the yard', () => {
  const spot = decorationYard([], false);
  expect(spot(above(15.9, 15.9), 'roof_beam', 90)).toEqual({ grid: { x: 15, y: 0, z: 12 }, inside: true });
  expect(spot(above(16.1, 15.9), 'roof_beam', 0)?.inside).toBe(false);
});

it('does not build on the original house or go above the last layer', () => {
  const high = { ...base, grid: { ...base.grid, y: 10 } };
  const spot = decorationYard([high], false);
  expect(spot(above(4, 4.5), 'icing_square', 0)?.grid.y).toBe(11);
  expect(spot(above(4, 4.5), 'gift_pile', 0)?.blocked).toBe('tall');
  const guided = decorationYard([{ ...base, targetId: 'house' }], false);
  expect(guided(above(4, 4.5), 'icing_square', 0)?.blocked).toBe('taken');
});
