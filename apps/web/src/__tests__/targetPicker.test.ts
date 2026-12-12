import { BRICK_CATALOG_BY_KIND, BLUEPRINT_BY_TARGET_ID, type BlueprintTarget } from '@gingerbread/domain';
import { OrthographicCamera, PerspectiveCamera, Vector3, type Camera } from 'three';
import { expect, it } from 'vitest';
import { bookView, frameBook, gridToWorldCenter } from '../three/coords';
import { createTargetPicker } from '../three/targetPicker';

type Viewport = Parameters<ReturnType<typeof createTargetPicker>>[3];

function centerOf(target: BlueprintTarget) {
  const { footprint } = BRICK_CATALOG_BY_KIND[target.brickKind];
  return new Vector3(...gridToWorldCenter(target.grid, footprint, target.requiredRotation));
}

function clientPoint(camera: Camera, viewport: Viewport, world: Vector3): [number, number] {
  const point = world.clone().project(camera);
  return [
    viewport.left + (point.x + 1) * viewport.width / 2,
    viewport.top + (1 - point.y) * viewport.height / 2,
  ];
}

function houseCamera(section: number, { width, height }: Viewport) {
  const camera = new PerspectiveCamera(40, width / height, .4, 180);
  frameBook(camera, bookView(section, width, height), false, width, height);
  camera.updateMatrixWorld();
  return camera;
}

const frontViewport = { left: 0, top: 0, width: 800, height: 600 };

function frontCamera() {
  const camera = new OrthographicCamera(-20, 20, 15, -15, .4, 180);
  camera.position.set(0, 4.5, 24);
  camera.lookAt(0, 4.5, 0);
  camera.updateMatrixWorld();
  return camera;
}

it('fits the visible end of a rafter beyond the center catch radius on a wide screen', () => {
  const viewport = { left: 0, top: 0, width: 1920, height: 1080 };
  const camera = houseCamera(3, viewport);
  const rafter = BLUEPRINT_BY_TARGET_ID.piece_5_4_8!;
  const center = centerOf(rafter);
  const [cx, cy] = clientPoint(camera, viewport, center);
  const [x, y] = clientPoint(camera, viewport, center.add(new Vector3(0, .25, 1.85)));

  expect(Math.hypot(x - cx, y - cy)).toBeGreaterThan(46);
  expect(createTargetPicker()(x, y, camera, viewport, rafter, null, false)).toBe(rafter);
});

it.each([0, 90, 180, 270] as const)('fits a wall at %i degrees on a phone with an offset canvas', rotation => {
  const viewport = { left: 127, top: 63, width: 390, height: 844 };
  const camera = houseCamera(2, viewport);
  const wall = { ...BLUEPRINT_BY_TARGET_ID.s2_left_wall!, grid: { x: 6, y: 1, z: 6 }, requiredRotation: rotation };
  const center = centerOf(wall);
  const alongX = rotation === 0 || rotation === 180;
  const [cx, cy] = clientPoint(camera, viewport, center);
  const [x, y] = clientPoint(camera, viewport, center.add(new Vector3(alongX ? 2.8 : 0, 1.35, alongX ? 0 : -2.8)));
  const pick = createTargetPicker();

  expect(Math.hypot(x - cx, y - cy)).toBeGreaterThan(36);
  expect(pick(x, y, camera, viewport, wall, null, false)).toBe(wall);
  expect(pick(x - viewport.left, y - viewport.top, camera, viewport, wall, null, false)).toBeNull();
});

it('catches the upper face of the wall beyond the projected floor area', () => {
  const viewport = { left: 0, top: 0, width: 1920, height: 1080 };
  const camera = houseCamera(2, viewport);
  const wall = BLUEPRINT_BY_TARGET_ID.s2_back_wall!;
  const center = centerOf(wall);
  const [cx, cy] = clientPoint(camera, viewport, center);
  const [x, y] = clientPoint(camera, viewport, center.add(new Vector3(0, 1.45, .45)));

  expect(Math.hypot(x - cx, y - cy)).toBeGreaterThan(46);
  expect(createTargetPicker()(x, y, camera, viewport, wall, null, false)).toBe(wall);
});

it('adds six CSS pixels around the outline with rounded corners', () => {
  const camera = frontCamera();
  const wall = BLUEPRINT_BY_TARGET_ID.s2_back_wall!;
  const [x, y] = clientPoint(camera, frontViewport, centerOf(wall).add(new Vector3(3, 1.5, 0)));
  const pick = createTargetPicker();

  expect(pick(x + 5, y, camera, frontViewport, wall, null, false)).toBe(wall);
  expect(pick(x + 7, y, camera, frontViewport, wall, null, true)).toBeNull();
  expect(pick(x + 4, y - 4, camera, frontViewport, wall, null, false)).toBe(wall);
  expect(pick(x + 5, y - 5, camera, frontViewport, wall, null, false)).toBeNull();

  camera.rotateZ(Math.PI / 4);
  camera.updateMatrixWorld();
  const [cx, cy] = clientPoint(camera, frontViewport, centerOf(wall));
  // The rotated wall spans 64 pixels either side of center but leaves this corner empty.
  expect(pick(cx + 58, cy - 58, camera, frontViewport, wall, null, false)).toBeNull();
});

it('keeps the 36px center catch and expands it to 46px while aligned', () => {
  const camera = frontCamera();
  const brick = BLUEPRINT_BY_TARGET_ID.piece_4_1_4!;
  const [x, y] = clientPoint(camera, frontViewport, centerOf(brick));
  const pick = createTargetPicker();

  expect(pick(x + 35, y, camera, frontViewport, brick, null, false)).toBe(brick);
  expect(pick(x + 37, y, camera, frontViewport, brick, null, false)).toBeNull();
  expect(pick(x + 45, y, camera, frontViewport, brick, null, true)).toBe(brick);
  expect(pick(x + 47, y, camera, frontViewport, brick, null, true)).toBeNull();
});

it('prefers the partner shape and its edge slop inside the aligned center radius', () => {
  const camera = frontCamera();
  const own = BLUEPRINT_BY_TARGET_ID.piece_4_1_4!;
  const other: BlueprintTarget = {
    ...BLUEPRINT_BY_TARGET_ID.s2_back_wall!, kit: 'B', grid: { x: 6, y: 0, z: 4 },
  };
  const [x, y] = clientPoint(camera, frontViewport, centerOf(own));
  const pick = createTargetPicker();

  expect(pick(x, y, camera, frontViewport, own, other, true)).toBe(own);
  expect(pick(x + 90, y, camera, frontViewport, own, other, true)).toBe(other);
  expect(pick(x + 31, y, camera, frontViewport, own, other, true)).toBe(other);
  expect(pick(x + 25, y, camera, frontViewport, own, other, true)).toBe(other);
  expect(pick(x + 18, y, camera, frontViewport, own, other, true)).toBe(own);
});

it('picks the nearer brick where two silhouettes overlap, regardless of whose it is', () => {
  const camera = new PerspectiveCamera(40, frontViewport.width / frontViewport.height, .4, 180);
  camera.position.set(0, 4.5, 18);
  camera.lookAt(0, 4.5, 0);
  camera.updateMatrixWorld();
  const rafter = BLUEPRINT_BY_TARGET_ID.piece_5_4_8!;
  const back: BlueprintTarget = { ...rafter, grid: { x: 7, y: 4, z: 5 }, requiredRotation: 0 };
  const front: BlueprintTarget = { ...rafter, targetId: 'front', kit: 'A', grid: { x: 4, y: 4, z: 10 }, requiredRotation: 0 };
  const backCenter = clientPoint(camera, frontViewport, centerOf(back));
  const frontCenter = clientPoint(camera, frontViewport, centerOf(front));
  const overlap = clientPoint(camera, frontViewport, new Vector3(-.25, 4.5, -2.5));
  const pick = createTargetPicker();

  expect(pick(...backCenter, camera, frontViewport, front, back, true)).toBe(back);
  expect(pick(...frontCenter, camera, frontViewport, front, back, false)).toBe(front);
  expect(pick(...overlap, camera, frontViewport, front, back, false)).toBe(front);
  expect(pick(...overlap, camera, frontViewport, back, front, true)).toBe(front);
});

it('reads the current camera pose and ignores a centered brick behind the camera', () => {
  const camera = frontCamera();
  const brick = BLUEPRINT_BY_TARGET_ID.piece_4_1_4!;
  const [x, y] = clientPoint(camera, frontViewport, centerOf(brick));
  const pick = createTargetPicker();

  expect(pick(x, y, camera, frontViewport, brick, null, false)).toBe(brick);
  camera.position.x += 6;
  expect(pick(x, y, camera, frontViewport, brick, null, false)).toBeNull();
  expect(pick(x - 120, y, camera, frontViewport, brick, null, false)).toBe(brick);

  camera.position.z = -12;
  expect(pick(x - 120, y, camera, frontViewport, brick, null, true)).toBeNull();
});
