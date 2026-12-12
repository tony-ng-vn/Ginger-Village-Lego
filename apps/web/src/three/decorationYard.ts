import { Box3, MathUtils, Plane, Vector3, type Ray } from 'three';
import {
  BRICK_CATALOG_BY_KIND,
  MAX_PLOT_HEIGHT,
  PLOT_GRID_SIZE,
  computeOccupiedCellMap,
  getOccupiedCells,
  getRotatedFootprint,
  type BrickKind,
  type GridCoord,
  type PlacedBrick,
  type RotationDeg,
} from '@gingerbread/domain';
import { hasStuds } from './studGroups';

export interface DecorationSpot {
  grid: GridCoord;
  inside: boolean;
  blocked?: 'taken' | 'tall';
}

const half = PLOT_GRID_SIZE / 2;
const snow = new Plane(new Vector3(0, 1, 0), 0);

// The instanced walls have no individual click handlers. Use the same occupied
// cells as the room and take the first piece between the camera and the snow.
export function decorationYard(bricks: readonly PlacedBrick[], lifted: boolean) {
  const occupied = computeOccupiedCellMap(bricks);
  const solids = bricks.filter(brick => !lifted || brick.layer !== 'roof').map(brick => {
    const { x, y, z } = brick.grid;
    const { w, h, d } = getRotatedFootprint(BRICK_CATALOG_BY_KIND[brick.brickKind].footprint, brick.rotation);
    const box = new Box3(new Vector3(x - half, y, z - half), new Vector3(x + w - half, y + h, z + d - half));
    return { box, stackable: !brick.targetId && hasStuds(brick.brickKind) };
  });
  const point = new Vector3();
  const hit = new Vector3();

  return (ray: Ray, kind: BrickKind, rotation: RotationDeg): DecorationSpot | null => {
    if (!ray.intersectPlane(snow, point)) return null;
    let distance = ray.origin.distanceToSquared(point);
    let support: typeof solids[number] | undefined;
    for (const solid of solids) {
      if (!ray.intersectBox(solid.box, hit)) continue;
      const next = hit.distanceToSquared(ray.origin);
      if (next >= distance) continue;
      distance = next;
      point.copy(hit);
      support = solid;
    }

    // A matching brick snaps to the full row even if the finger hit its side.
    function start(axis: 'x' | 'z', length: number) {
      const centered = Math.round(point[axis] + half - length / 2);
      const box = support?.box;
      if (box && box.max[axis] - box.min[axis] >= length) {
        return MathUtils.clamp(centered, box.min[axis] + half, box.max[axis] + half - length);
      }
      return MathUtils.clamp(centered, 0, PLOT_GRID_SIZE - length);
    }

    const { footprint } = BRICK_CATALOG_BY_KIND[kind];
    const { w, h, d } = getRotatedFootprint(footprint, rotation);
    const grid = { x: start('x', w), y: support?.box.max.y ?? 0, z: start('z', d) };
    const inside = Math.max(Math.abs(point.x), Math.abs(point.z)) <= half;
    if (support && !support.stackable) return { grid, inside, blocked: 'taken' };
    if (grid.y + h > MAX_PLOT_HEIGHT) return { grid, inside, blocked: 'tall' };
    if (getOccupiedCells(grid, footprint, rotation).some(cell => occupied.has(cell))) {
      return { grid, inside, blocked: 'taken' };
    }
    return { grid, inside };
  };
}
