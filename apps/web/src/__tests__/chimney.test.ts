import { expect, it } from 'vitest';
import { SEEDED_SAMPLE_HOUSES } from '@gingerbread/domain';
import { chimneyVent, firelight } from '../three/chimney';

it('needs a hearth and both settled chimney caps before the cottage can smoke', () => {
  const bricks = SEEDED_SAMPLE_HOUSES[0]!.placedBricks;
  const caps = bricks.filter(b => b.brickKind === 'icing_square' && b.grid.y === 9);
  expect(caps).toHaveLength(2);
  expect(chimneyVent(bricks, {})).toEqual([2.5, 10, -2]);
  expect(chimneyVent(bricks.filter(b => b.brickKind !== 'hearth_fireplace'), {})).toBeNull();
  for (const cap of caps) {
    expect(chimneyVent(bricks.filter(b => b !== cap), {})).toBeNull();
    expect(chimneyVent(bricks, { [cap.brickId]: 0 })).toBeNull();
  }
});

it('lights the center of the opening even when the fireplace turns', () => {
  const brick = SEEDED_SAMPLE_HOUSES[0]!.placedBricks.find(b => b.brickKind === 'hearth_fireplace')!;
  expect(firelight(brick)).toEqual([0, 1.55, -1.7]);
  const [x, y, z] = firelight({ ...brick, rotation: 90 });
  expect(x).toBeCloseTo(.3);
  expect(y).toBe(1.55);
  expect(z).toBeCloseTo(-2);
});
