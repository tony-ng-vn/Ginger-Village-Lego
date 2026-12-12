import { liftPiece, returnCorner, station, wideTable, type walkHome } from './builderWalk';
import { Box3, MathUtils, Vector3, type Camera, PerspectiveCamera } from 'three';
import {
  BRICK_CATALOG_BY_KIND,
  PLOT_GRID_SIZE,
  type PlacedBrick,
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
export function homecomingPose(t: number, side: number, returning?: ReturnType<typeof walkHome>) {
  const gate = 1.25;
  if (returning && t < gate) return returning.at(returning.duration * t / gate);
  const across = MathUtils.smoothstep(t, gate, 3.35);
  const towardDoor = MathUtils.smoothstep(t, 3.15, 5.05);
  const turn = MathUtils.smoothstep(t, 2.9, 3.6);
  const faceOut = MathUtils.smoothstep(t, 4.95, 5.9);
  return {
    x: side * MathUtils.lerp(4.7, 0.46, across),
    y: 0,
    z: MathUtils.lerp(7.15, 4.8, towardDoor),
    yaw: -side * (MathUtils.lerp(.48, Math.PI / 2, MathUtils.smoothstep(t, gate, 1.65)) +
      Math.PI / 2 * turn - (Math.PI - 0.18) * faceOut),
    bend: 0,
  };
}

// Fit the yard and chimney in the part of the canvas left between the controls.
export function frameVillage(
  camera: PerspectiveCamera, target: Vector3, width: number, height: number,
  top: number, bottom: number, tall = false,
) {
  const focal = height / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)));
  // Allow for the front garden being closer to the eye than the ridge.
  const distance = Math.max(
    24, 4 + (tall ? 21 : 18) * focal / width, 4 + (tall ? 22.8 : 16.5) * focal / Math.max(120, bottom - top),
  );
  camera.position.setFromSphericalCoords(distance, Math.PI / 2 - 0.36, 0.39).add(target);
  camera.setViewOffset(width, height, 0, (height - top - bottom) / 2, width, height);
  camera.lookAt(target);
}

export interface SceneFrame {
  top: number;
  bottom: number;
}

// The held halves reach higher than the roof. Leave room for the names over
// the hats, then come closer once both seats have committed their pieces.
export function windowFrame(width: number, height: number, frame: SceneFrame, joining: boolean) {
  const focal = height / (2 * Math.tan(MathUtils.degToRad(20)));
  const space = Math.max(88, frame.bottom - frame.top - 40);
  const focus = new Vector3(0, joining ? 5.65 : 4.8, 4);
  const distance = Math.max(
    16.8, (joining ? 14.3 : 16.8) * height / width,
    3 + (joining ? 9.1 : 11.3) * focal / space,
  );
  const eye = new Vector3(0, .22, .976).multiplyScalar(distance).add(focus);
  return { eye, focus, offset: (height - frame.top - frame.bottom) / 2 - 6 };
}

// At the gate the boots are closest to the camera. At the door the chimney
// occupies more of the shot. Ease between the two fits instead of chasing each step.
export function porchFrame(start: number, width: number, height: number, frame: SceneFrame, seconds: number, tall = false) {
  const t = MathUtils.smoothstep(seconds, 2.1, 7);
  const focal = height / (2 * Math.tan(MathUtils.degToRad(20)));
  const space = Math.max(96, frame.bottom - frame.top - 22);
  const center = (height - frame.top - frame.bottom) / 2;
  const approach = Math.max(start, 7 + (tall ? 22 : 14) * focal / space, 7 + 14.8 * focal / width);
  const doorstep = Math.max(start * .79, 24, 2 + (tall ? 21 : 12.8) * focal / space);
  return {
    distance: MathUtils.lerp(approach, doorstep, t),
    pitch: MathUtils.lerp(.375, .226, t),
    yaw: MathUtils.lerp(.313, .086, t),
    offset: tall ? center : center - MathUtils.lerp(.04, .1, t) * space,
  };
}

// Fit the handoff at the near edge as well as the uppermost far corner.
// This depends on the usable height between the nameplate and the open book.
export function bookView(section: number, width: number, screenHeight: number, yard?: SceneFrame, tall = false) {
  const height = section === 1 ? .65 : section === 2 ? 1.85 : section === 3 ? 4.15 : tall ? 7.35 : 3.29;
  const pitch = yard ? .5 : section === 1 ? .715 : section === 2 ? .648 : section === 3 ? .54 : .375;
  const narrow = !wideTable(width, screenHeight);
  const yaw = yard ? .19 : section === 1 ? .048 : section === 2 ? (narrow ? .085 : .137)
    : section === 3 && narrow ? .235 : .313;
  const aspect = width / screenHeight;
  const focus = screenHeight / (2 * Math.tan(MathUtils.degToRad(20)));
  const compact = screenHeight <= 560;
  const floor = yard ? screenHeight - yard.bottom + 5 : compact ? 103 : MathUtils.clamp(112 + screenHeight * .11, 184, 215);
  const header = yard ? yard.top + 5 : compact ? 53 : 79;
  const offset = (floor - header) * .5;
  const half = Math.max(yard ? 48 : 70, (screenHeight - floor - header) * .5);
  let distance = Math.max(section === 1 ? 19 : section === 2 ? 20.7 : section === 3 ? 22 : 29,
    (section <= 2 ? 15.9 : section === 3 ? 19 : 23.5) / aspect);
  function fit(x: number, y: number, z: number, radius: number) {
    const across = x * Math.cos(yaw) - z * Math.sin(yaw);
    const depth = x * Math.sin(yaw) + z * Math.cos(yaw);
    const up = (y - height) * Math.cos(pitch) - depth * Math.sin(pitch);
    const near = (y - height) * Math.sin(pitch) + depth * Math.cos(pitch);
    distance = Math.max(distance, near + focus * Math.max(
      (Math.abs(up) + radius) / half, (Math.abs(across) + radius) * 2 / width,
    ));
  }
  const high = section === 1 ? 1 : section === 2 ? 4 : 9;
  for (const side of [-1, 1]) {
    if (tall && section >= 4) {
      fit(side * 4, 16.9, -3, .35);
      fit(side * 6, 0, 7.15, .35);
      fit(side * 8, 4, 4, .35);
    }
    if (yard) {
      fit(side * HALF_GRID, 0, HALF_GRID, .35);
      fit(side * HALF_GRID, 0, -HALF_GRID, .35);
      fit(side * 2.5, 10.4, -2.5, .35);
    }
    fit(side * 4, high, -4, .24);
    if (section >= 3) fit(side * 2.5, 10, -3, .22);
    if (section === 5) continue;
    if (narrow && (section === 2 || section === 3)) {
      fit(side * returnCorner.x, section === 2 ? 3.65 : 5.25, returnCorner.z, .6);
    }
    const base = station(side, wideTable(width, screenHeight), section > 3, false);
    fit(base.x, 0, base.z, .34);
    // At the sides a step toward the player also moves the hat closer to the edge.
    if (base.beside) fit(base.x, 2.22, base.z + base.stroll + .25, 1.04);
    else fit(base.x, 1.4, base.z, .9);
    const brick = liftPiece(base, 0).position;
    fit(brick.x, brick.y, brick.z, .75);
  }
  return { height, distance, offset, pitch, yaw };
}

export function frameBook(camera: PerspectiveCamera, view: ReturnType<typeof bookView>,
  rear: boolean, width: number, screenHeight: number) {
  const { height, distance, pitch, yaw, offset } = view;
  camera.position.setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw + (rear ? Math.PI : 0));
  camera.position.y += height;
  camera.setViewOffset(width, screenHeight, 0, offset, width, screenHeight);
  camera.lookAt(0, height, 0);
  camera.updateProjectionMatrix();
}

export const postcardSize = { width: 1440, height: 840 };

type PrintedBrick = Pick<PlacedBrick, 'brickKind' | 'grid' | 'rotation'> & { brickId?: string };
export function postcardCamera(bricks: readonly PrintedBrick[]) {
  const camera = new PerspectiveCamera(39, postcardSize.width / postcardSize.height, .4, 180);
  const tall = bricks.some(b => b.brickId?.startsWith('house-'));
  camera.position.set(2.5, tall ? 11.15 : 7.8, tall ? 32.8 : 24.1);
  camera.lookAt(0, tall ? 7.1 : 4.1, 0);
  camera.updateMatrixWorld();

  // The upper front right stud is closest to this camera. Only pull back
  // when a tall addition there would touch the edge of the print.
  const corner = new Vector3();
  const slope = .94 * Math.tan(MathUtils.degToRad(camera.fov / 2));
  let extra = 0;
  for (const { brickKind, grid, rotation } of bricks) {
    const { w, h, d } = getRotatedFootprint(BRICK_CATALOG_BY_KIND[brickKind].footprint, rotation);
    corner.set(grid.x + w - HALF_GRID, grid.y + h + .16, grid.z + d - HALF_GRID)
      .applyMatrix4(camera.matrixWorldInverse);
    extra = Math.max(extra, corner.y / slope + corner.z);
  }
  camera.translateZ(extra);
  camera.updateMatrixWorld();
  return camera;
}
