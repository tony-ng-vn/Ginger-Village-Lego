import {
  BRICK_CATALOG_BY_KIND, cellKey, getRotatedFootprint, isRotationEquivalent, isWithinPlotBounds,
} from './bricks.js';
import { bookIndex, planBook, type HousePlan } from './housePlans.js';
import type { BlueprintTarget, BrickKind, PlacedBrick } from './types.js';

type Piece = Pick<PlacedBrick, 'brickKind' | 'grid' | 'rotation'>;

export function clipsToWall(kind: BrickKind) {
  return kind === 'candy_window_sill' || kind === 'door_wreath' || kind === 'light_strip';
}

// Test the exact stud boxes in one pass. Two faces that meet have zero overlap
// on one axis. An edge or a corner alone cannot carry a load.
export function fitProblem(built: readonly Piece[], piece: Piece) {
  const { grid, brickKind, rotation } = piece;
  const { footprint } = BRICK_CATALOG_BY_KIND[brickKind];
  if (!isWithinPlotBounds(grid, footprint, rotation)) return 'outside';
  const shape = getRotatedFootprint(footprint, rotation);
  const { x, y, z } = grid;
  const side = clipsToWall(brickKind);
  let attached = y === 0;
  for (const b of built) {
    const { w, h, d } = getRotatedFootprint(BRICK_CATALOG_BY_KIND[b.brickKind].footprint, b.rotation);
    const dx = Math.min(x + shape.w - b.grid.x, b.grid.x + w - x);
    if (dx < 0) continue;
    const dz = Math.min(z + shape.d - b.grid.z, b.grid.z + d - z);
    if (dz < 0) continue;
    const dy = Math.min(y + shape.h - b.grid.y, b.grid.y + h - y);
    if (dx > 0 && dz > 0) {
      if (dy > 0) return 'occupied';
      if (dy === 0) attached = true;
    } else if (side && dy > 0 && (dx > 0 || dz > 0)) attached = true;
  }
  return attached ? null : 'unsupported';
}

// Compare the physical result with just the pages played. Exchanging two
// identical pieces between players should not count as a mistake.
export function verifyBook(plan: HousePlan, built: readonly PlacedBrick[]) {
  const book = planBook(plan);
  const expected = new Map<string, BlueprintTarget>();
  for (const b of built) {
    const index = bookIndex(b.targetId);
    if (index === undefined) continue;
    const target = book[index]!;
    const { x, y, z } = target.grid;
    expected.set(cellKey(x, y, z), target);
  }
  const mistakes: { step: number; brick: PlacedBrick }[] = [];
  for (const brick of built) {
    const index = bookIndex(brick.targetId);
    if (index === undefined) continue;
    const { x, y, z } = brick.grid;
    const t = expected.get(cellKey(x, y, z));
    if (!t || t.brickKind !== brick.brickKind || brick.colorVariant !== t.defaultColorVariant ||
        !isRotationEquivalent(brick.rotation, t.requiredRotation, t.rotationSymmetry)) {
      mistakes.push({ step: Math.floor(index / 2) + 1, brick });
    }
  }
  return mistakes;
}
