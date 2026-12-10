import {
  PLOT_GRID_SIZE,
  getRotatedFootprint,
  type GridCoord,
  type GridSize,
  type RotationDeg,
} from '@gingerbread/domain';

const HALF_GRID = PLOT_GRID_SIZE / 2; // 8

/**
 * Converts integer Plot grid coordinates + brick footprint + yaw rotation
 * into centered 3D world space (baseplate spans X:[-8..8], Z:[-8..8], top at Y=0).
 */
export function gridToWorldCenter(
  grid: GridCoord,
  footprint: GridSize,
  rotation: RotationDeg,
): [number, number, number] {
  const rotated = getRotatedFootprint(footprint, rotation);
  const x = grid.x + rotated.w / 2 - HALF_GRID;
  const y = grid.y + rotated.h / 2;
  const z = grid.z + rotated.d / 2 - HALF_GRID;
  return [x, y, z];
}

/**
 * Converts a single 1x1x1 stud coordinate to centered world space.
 */
export function studToWorldCenter(grid: GridCoord): [number, number, number] {
  return [grid.x + 0.5 - HALF_GRID, grid.y + 0.5, grid.z + 0.5 - HALF_GRID];
}

/**
 * Converts discrete 90-degree domain yaw rotation to Three.js radians around Y.
 * Matches CANONICAL_BLUEPRINT facing convention (+Z front at 0°, +X at 90°, -Z at 180°, -X at 270°).
 */
export function rotationToRadians(rotation: RotationDeg): number {
  return (rotation * Math.PI) / 180;
}

/**
 * Converts a world point on the baseplate back into a clamped integer grid cell.
 */
export function worldToGridCell(worldX: number, worldZ: number): { x: number; z: number } {
  const x = Math.max(0, Math.min(PLOT_GRID_SIZE - 1, Math.floor(worldX + HALF_GRID)));
  const z = Math.max(0, Math.min(PLOT_GRID_SIZE - 1, Math.floor(worldZ + HALF_GRID)));
  return { x, z };
}

/**
 * Computes a gently curving snowy Village lane layout for published & sample Houses.
 */
export function getVillageHousePlacement(
  index: number,
  total: number,
): { position: [number, number, number]; yaw: number } {
  const spacing = 22;
  const centerOffset = ((total - 1) * spacing) / 2;
  const x = index * spacing - centerOffset;
  const curve = Math.sin(index * 0.72) * 5.5;
  const z = curve;
  const yaw = -Math.cos(index * 0.72) * 0.14;
  return {
    position: [x, 0, z],
    yaw,
  };
}
