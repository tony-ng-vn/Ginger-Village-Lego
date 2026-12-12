import { Box3, MathUtils, Vector3, type Camera, type PerspectiveCamera } from 'three';
import {
  PLOT_GRID_SIZE,
  getRotatedFootprint,
  type GridCoord,
  type GridSize,
  type RotationDeg,
} from '@gingerbread/domain';

const viewBounds = new Box3();
const lowerCorner = new Vector3();
const cameraUp = new Vector3();

// Follow the view ray toward the player until the entire brick clears the board.
// Moving on that ray preserves the fingertip position even when the camera is tilted.
export function carryPoint(
  point: Vector3, camera: Camera, x: number, y: number,
  bounds?: Box3, pageEdge?: number, lift = 1,
) {
  const clearance = point.y;
  const depth = point.project(camera).z;
  point.set(x, y, depth).unproject(camera);
  if (point.y < clearance && camera.position.y > clearance) {
    point.lerp(camera.position, (clearance - point.y) / (camera.position.y - point.y));
  }

  if (!bounds || pageEdge === undefined) return;
  // Project the lowest near corner. The page is below the optical center.
  viewBounds.copy(bounds).translate(point).applyMatrix4(camera.matrixWorldInverse);
  lowerCorner.set(0, viewBounds.min.y, viewBounds.max.z).applyMatrix4(camera.projectionMatrix);
  if (lowerCorner.y >= pageEdge) return;
  lowerCorner.y = pageEdge;
  lowerCorner.applyMatrix4(camera.projectionMatrixInverse);
  cameraUp.setFromMatrixColumn(camera.matrixWorld, 1);
  point.addScaledVector(cameraUp, (lowerCorner.y - viewBounds.min.y) * lift);
}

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

// Meet outside the gate before turning up the narrow path between the candy canes.
export function homecomingPose(t: number, side: number) {
  const across = MathUtils.smoothstep(t, 0.45, 3.15);
  const towardDoor = MathUtils.smoothstep(t, 2.9, 4.95);
  const turn = MathUtils.smoothstep(t, 2.65, 3.4);
  const faceOut = MathUtils.smoothstep(t, 4.85, 5.9);
  return {
    x: side * MathUtils.lerp(4.7, 0.46, across),
    z: MathUtils.lerp(6.95, 4.8, towardDoor),
    yaw: -side * (MathUtils.lerp(0.55, Math.PI / 2, MathUtils.smoothstep(t, 0, 0.5)) +
      Math.PI / 2 * turn - (Math.PI - 0.18) * faceOut),
    stride: Math.sin(t * 12) * Math.sin((across + towardDoor) * Math.PI / 2),
  };
}

// Fit the yard and chimney in the part of the canvas left between the controls.
export function frameVillage(
  camera: PerspectiveCamera, target: Vector3, width: number, height: number,
  top: number, bottom: number,
) {
  const focal = height / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)));
  // Allow for the front garden being closer to the eye than the ridge.
  const distance = Math.max(
    24, 4 + 18 * focal / width, 4 + 16.5 * focal / Math.max(120, bottom - top),
  );
  camera.position.setFromSphericalCoords(distance, Math.PI / 2 - 0.36, 0.39).add(target);
  camera.setViewOffset(width, height, 0, (height - top - bottom) / 2, width, height);
  camera.lookAt(target);
}

// A short screen needs more headroom for the chimney and the invitation to decorate.
export function porchFrame(start: number, width: number, height: number) {
  const floor = height < 570 ? 30 : width <= height ? 26 : 28;
  return { distance: Math.min(start, Math.max(floor, start * .79)), pitch: .226, yaw: .086 };
}
