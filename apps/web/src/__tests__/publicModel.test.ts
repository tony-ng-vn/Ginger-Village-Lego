import { expect, it } from 'vitest';
import { CANONICAL_BLUEPRINT, housePlans, planBook } from '@gingerbread/domain';
import { planStamp } from '../lib/housePlans';
import { publicModel } from '../lib/publicModel';

it('keeps the footprints and colors of freely placed pieces, even with old plan prefixes', () => {
  for (const plan of housePlans) {
    const placedBricks = CANONICAL_BLUEPRINT.map((t, i) => ({
      brickId: (i % 2 ? '' : 'house-beacon-') + i, targetId: t.targetId, brickKind: t.brickKind,
      layer: t.layer, grid: { x: t.grid.x, y: t.grid.y, z: 15 - t.grid.z },
      rotation: t.requiredRotation, colorVariant: t.defaultColorVariant, placedAtSeq: i + 1, placedBy: t.kit,
    }));
    const model = publicModel({ picturePlan: plan.id, placedBricks });
    expect(model.bricks).toBe(placedBricks);
    expect(model.plan).toBe(plan);
    expect(model.stage).toBe(0);
  }
});

it('still reconstructs the catalog models from old public slots', () => {
  for (const plan of housePlans.slice(1)) {
    const placedBricks = CANONICAL_BLUEPRINT.map((t, i) => ({
      brickId: planStamp(plan) + i, targetId: t.targetId, brickKind: t.brickKind,
      layer: t.layer, grid: t.grid, rotation: t.requiredRotation, colorVariant: t.defaultColorVariant,
      placedAtSeq: i + 1, placedBy: t.kit,
    }));
    const model = publicModel({ placedBricks });
    expect(model.plan).toBe(plan);
    expect(model.bricks.map(b => b.grid)).toEqual(planBook(plan).map(t => t.grid));
    expect(model.stage).toBe(3);
  }
});
