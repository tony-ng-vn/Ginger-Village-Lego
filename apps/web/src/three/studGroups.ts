import {
  BRICK_CATALOG_BY_KIND, getOccupiedCells, type BrickKind, type PlacedBrick,
} from '@gingerbread/domain';

const plain = new Set<BrickKind>([
  'butter_brick', 'biscuit_square', 'icing_square', 'icing_brick', 'candy_square', 'roof_beam',
]);

export type StudFinish = 'biscuit' | 'icing' | 'candy';

export function studFinish(kind: BrickKind): StudFinish {
  switch (kind) {
    case 'icing_brick':
    case 'icing_square':
      return 'icing';
    case 'candy_square':
    case 'door_panel':
    case 'door_latch':
    case 'sugar_pane':
      return 'candy';
    default:
      return 'biscuit';
  }
}

export function hasStuds(kind: BrickKind) {
  return plain.has(kind) || kind === 'heart_left' || kind === 'heart_right' ||
    kind === 'sugar_pane' || kind === 'door_panel' || kind === 'door_latch';
}

export type StudGroup = {
  key: string;
  width: number;
  roof: boolean;
  studs: boolean;
  finish: StudFinish;
  bricks: PlacedBrick[];
};

export function groupStuds(bricks: readonly PlacedBrick[], active: Readonly<Record<string, unknown>> = {}) {
  const individual: PlacedBrick[] = [];
  const groups = new Map<string, StudGroup>();
  const occupied = new Map<string, boolean>();
  const settled = bricks.filter(b => active[b.brickId] === undefined && hasStuds(b.brickKind));
  for (const brick of settled) {
    const { footprint } = BRICK_CATALOG_BY_KIND[brick.brickKind];
    for (const key of getOccupiedCells(brick.grid, footprint, brick.rotation)) {
      occupied.set(key, brick.layer === 'roof');
    }
  }
  for (const brick of bricks) {
    if (!plain.has(brick.brickKind) || active[brick.brickId] !== undefined) {
      individual.push(brick);
      continue;
    }
    const roof = brick.layer === 'roof';
    const { footprint } = BRICK_CATALOG_BY_KIND[brick.brickKind];
    const above = { ...brick.grid, y: brick.grid.y + 1 };
    // Studs below a removable roof must reappear when the roof lifts.
    const studs = getOccupiedCells(above, footprint, brick.rotation).some(key => occupied.get(key) !== roof);
    const width = footprint.w;
    const finish = studFinish(brick.brickKind);
    const key = [width, roof, studs, finish].join('/');
    const group = groups.get(key) ?? { key, width, roof, studs, finish, bricks: [] as PlacedBrick[] };
    group.bricks.push(brick);
    groups.set(key, group);
  }
  return { groups: Array.from(groups.values()), individual };
}
