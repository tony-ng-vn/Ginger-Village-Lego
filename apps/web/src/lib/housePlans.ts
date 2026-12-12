import {
  BLUEPRINT_BY_TARGET_ID, BRICK_CATALOG_BY_KIND, CANONICAL_BLUEPRINT, bookIndex, cottage,
  planBook, planById, type BlueprintTarget, type HousePlan, type PlacedBrick,
} from '@gingerbread/domain';

export { cottage, housePlans, planBook, planStep, type HousePlan } from '@gingerbread/domain';

// An empty room travels by invitation. Each saved brick then identifies the plan,
// including in an old tab, a replay and the public village, without a private link.
export function planStamp(p: HousePlan) {
  return p === cottage ? '' : 'house-' + p.id + '-';
}

export function planForRoom(bricks: readonly PlacedBrick[], invited?: string | null) {
  const first = bricks.find(b => b.targetId);
  const id = first ? /^house-([a-z]+)-/.exec(first.brickId)?.[1] : invited;
  return (id && planById(id)) || cottage;
}

// One stored slot per hand per page keeps existing rooms and the shared clock compatible.
// The published snapshot and both players interpret that slot with the same book.
export function roomPlacement(p: HousePlan, piece: BlueprintTarget, id: string) {
  const target = BLUEPRINT_BY_TARGET_ID[piece.targetId] ?? piece;
  return {
    brickId: planStamp(p) + id, targetId: target.targetId,
    brickKind: target.brickKind, grid: target.grid, rotation: target.requiredRotation,
    colorVariant: target.defaultColorVariant, layer: target.layer,
  };
}

// Rotate the palette so the original default means the new plan's default in either direction.
function convertColor(color: string, from: BlueprintTarget, to: BlueprintTarget) {
  const source = BRICK_CATALOG_BY_KIND[from.brickKind].colorVariants;
  const dest = BRICK_CATALOG_BY_KIND[to.brickKind].colorVariants;
  const offset = source.findIndex(c => c.key === color) - source.findIndex(c => c.key === from.defaultColorVariant);
  const index = dest.findIndex(c => c.key === to.defaultColorVariant);
  const size = Math.min(source.length, dest.length);
  return dest[(index + offset + size) % size]!.key;
}

export function roomColor(p: HousePlan, id: string | null, color: string) {
  const i = bookIndex(id);
  if (i === undefined || p === cottage) return color;
  return convertColor(color, planBook(p)[i]!, CANONICAL_BLUEPRINT[i]!);
}

export function displayBricks(p: HousePlan, bricks: readonly PlacedBrick[]): readonly PlacedBrick[] {
  if (p === cottage) return bricks;
  const book = planBook(p);
  return bricks.map(b => {
    const i = bookIndex(b.targetId);
    if (i === undefined) return b;
    const t = book[i]!;
    return { ...b, brickKind: t.brickKind, grid: t.grid, rotation: t.requiredRotation,
      colorVariant: convertColor(b.colorVariant, CANONICAL_BLUEPRINT[i]!, t) };
  });
}

// Pages 45, 59 and 107 close the walls, the eaves and the roof respectively.
const sharedPages = [45, 59, 107].map(page =>
  CANONICAL_BLUEPRINT.slice(page * 2 - 2, page * 2).map(t => t.targetId));

export function landmarkStage(bricks: readonly Pick<PlacedBrick, 'brickId' | 'targetId'>[],
  moving: Readonly<Record<string, unknown>> = {}) {
  const seated = new Set(bricks.filter(b => !moving[b.brickId]).map(b => b.targetId));
  const next = sharedPages.findIndex(page => !page.every(target => seated.has(target)));
  return next === -1 ? sharedPages.length : next;
}
