import { BRICK_CATALOG_BY_KIND, type PlacedBrick } from '@gingerbread/domain';
import { gridToWorldCenter, rotationToRadians, studToWorldCenter } from './coords';

// The book ends the flue with two roof squares on the tenth course.
export function chimneyVent(bricks: readonly PlacedBrick[], moving: Readonly<Record<string, unknown>>) {
  if (!bricks.some(b => b.brickKind === 'hearth_fireplace')) return null;
  const caps = bricks.filter(b => b.targetId && b.grid.y === 9 && b.brickKind === 'icing_square'
    && moving[b.brickId] === undefined);
  if (caps.length !== 2) return null;
  const [x, y, z] = studToWorldCenter(caps[0]!.grid);
  const [otherX, , otherZ] = studToWorldCenter(caps[1]!.grid);
  return [(x + otherX) / 2, y + .5, (z + otherZ) / 2] as const;
}

// The flame is low in the arch. Put the light just outside so it reaches the rug.
export function firelight(hearth: PlacedBrick): [number, number, number] {
  const { footprint } = BRICK_CATALOG_BY_KIND.hearth_fireplace;
  const [x, y, z] = gridToWorldCenter(hearth.grid, footprint, hearth.rotation);
  const angle = rotationToRadians(hearth.rotation);
  return [x + Math.sin(angle) * .8, y - .45, z + Math.cos(angle) * .8];
}
