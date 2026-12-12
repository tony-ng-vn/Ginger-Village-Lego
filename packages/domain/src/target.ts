import { BRICK_CATALOG_BY_KIND } from './bricks.js';
import type { BlueprintTarget, BrickKind, BuilderSlot, GridCoord, RotationDeg, StageNumber } from './types.js';

export function makeTarget(
  targetId: string,
  stage: StageNumber,
  kit: BuilderSlot,
  brickKind: BrickKind,
  grid: GridCoord,
  requiredRotation: RotationDeg = 0,
  overrides?: {
    layer?: BlueprintTarget['layer'];
    category?: BlueprintTarget['category'];
    defaultColorVariant?: string;
  },
): BlueprintTarget {
  const def = BRICK_CATALOG_BY_KIND[brickKind];
  return {
    targetId,
    stage,
    kit,
    category: overrides?.category ?? def.category,
    layer: overrides?.layer ?? def.defaultLayer,
    brickKind,
    grid,
    requiredRotation,
    rotationSymmetry: def.rotationSymmetry,
    defaultColorVariant: overrides?.defaultColorVariant ?? def.defaultColorVariant,
  };
}
