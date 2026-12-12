import { expect, it } from 'vitest';
import { SEEDED_SAMPLE_HOUSES } from '@gingerbread/domain';
import { chimneyVent } from '../three/chimney';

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
