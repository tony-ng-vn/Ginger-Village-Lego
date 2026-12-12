import { expect, it } from 'vitest';
import { type PlacedBrick, BRICK_CATALOG_BY_KIND, CANONICAL_BLUEPRINT, getRotatedFootprint } from '@gingerbread/domain';
import { bookView, frameBook, gridToWorldCenter } from '../three/coords';
import { Box3, PerspectiveCamera, Ray, Vector3 } from 'three';
import { ground } from '../three/workPath';
import { BuilderTrack } from '../three/builderTrack';
import { builderAt, delivery, liftPiece, station, walkHome, wideTable } from '../three/builderWalk';

it('keeps the builder outside the wall when putting in a pane, looking at it from either side', () => {
  for (const z of [-3.5, 3.5]) {
    for (const side of [-1, 1]) {
      for (const rear of [true, false]) {
        const base = station(side, false, false, rear);
        const spot = new Vector3(side * 1.5, 3.22, z);
        const trip = delivery(base, liftPiece(base, 1100), spot);
        const feet = builderAt(trip.at(trip.duration), base);
        expect(Math.sign(z) * feet.z).toBeGreaterThan(4.3);
      }
    }
  }
});

it.each([2, 3])('keeps both faces and bricks visible past the walls and eaves in stage %i', stage => {
  const house = CANONICAL_BLUEPRINT.filter(part => part.stage <= stage).map(part => {
    const footprint = BRICK_CATALOG_BY_KIND[part.brickKind].footprint;
    const { w, h, d } = getRotatedFootprint(footprint, part.requiredRotation);
    const center = new Vector3(...gridToWorldCenter(part.grid, footprint, part.requiredRotation));
    return new Box3().setFromCenterAndSize(center, new Vector3(w, h + .2, d));
  });
  const ray = new Ray();
  const hit = new Vector3();
  for (const [width, height] of [[1280, 900], [768, 1024], [844, 390], [390, 844]] as const) {
    const camera = new PerspectiveCamera(40, width / height, .4, 180);
    for (const rear of [false, true]) {
      frameBook(camera, bookView(stage, width, height), rear, width, height);
      for (const side of [-1, 1]) {
        const base = station(side, wideTable(width, height), false, rear);
        for (let ms = 0; ms <= 1000; ms += 50) {
          const piece = liftPiece(base, ms);
          const feet = builderAt(piece, base);
          const face = new Vector3(feet.x, feet.y + 1.58 * base.size, feet.z);
          for (const point of [face, piece.position]) {
            // Check the cheek and the inner part of the grip, not only their centers.
            point.x -= side * base.direction * .4;
            ray.origin.copy(camera.position);
            ray.lookAt(point);
            const blocked = house.some(box => ray.intersectBox(box, hit) &&
              hit.distanceToSquared(camera.position) < point.distanceToSquared(camera.position));
            const label = [width, side, rear, ms, point === face ? 'face' : 'piece'].join('/');
            expect(blocked, label).toBe(false);
          }
        }
      }
    }
  }
});

function builtHouse() {
  const bricks: PlacedBrick[] = CANONICAL_BLUEPRINT.filter(t => t.stage <= 3).map((t, i) => ({
    brickId: 'brick' + i, targetId: t.targetId, placedAtSeq: i + 1, placedBy: t.kit, grid: t.grid,
    layer: t.layer, brickKind: t.brickKind, rotation: t.requiredRotation, colorVariant: t.defaultColorVariant,
  }));
  return ground(bricks);
}

it('uses a ladder to step off the roof before walking home across the snow', () => {
  const base = station(-1, false, false, false);
  const roof = { x: -.5, y: 9, z: .5, yaw: 2.1, bend: .7 };
  const home = walkHome(base, roof, builtHouse());
  expect(home.ladders.length).toBeGreaterThan(0);
  for (let frame = 0; frame <= 100; frame++) {
    const feet = home.at(home.duration * frame / 100);
    if (Math.abs(feet.x) < 4 && Math.abs(feet.z) < 4) expect(feet.y).toBeGreaterThanOrEqual(4);
    if (feet.climb) expect(feet.ladder).toBeDefined();
  }
  expect(home.at(home.duration)).toMatchObject({ x: base.x, y: 0, z: base.z });
});

it('carries the back lights around the built house and returns outside its walls', () => {
  const site = builtHouse();
  for (const side of [-1, 1]) {
    const base = station(side, false, true, false);
    const spot = new Vector3(0, 5.22, -4.5);
    const trip = delivery(base, liftPiece(base, 1000), spot, false, site, { w: 2, h: 1, d: 1 });
    const home = walkHome(base, builderAt(trip.at(trip.duration), base), site);
    for (let frame = 0; frame <= 120; frame++) {
      const load = trip.at(frame / 120 * trip.duration);
      const feet = home.at(frame / 120 * home.duration);
      for (const point of [builderAt(load, base), feet]) {
        if (Math.abs(point.z) < 4) expect(point.x * side).toBeGreaterThan(4);
      }
    }
  }
});

it('leaves room for both hats when the builders walk beside the plate on a tablet', () => {
  for (const [width, height] of [[768, 1024], [820, 1180], [900, 1120]] as const) {
    const camera = new PerspectiveCamera(40, width / height, .4, 180);
    for (const section of [1, 2, 3]) {
      frameBook(camera, bookView(section, width, height), false, width, height);
      camera.updateMatrixWorld();
      for (const side of [-1, 1]) {
        const track = new BuilderTrack(side);
        track.moveTo(station(side, wideTable(width, height), false, false));
        const now = performance.now();
        for (let ms = 0; ms <= 10000; ms += 250) {
          const { feet } = track.sample(now + ms, false);
          const brim = new Vector3(feet.x + side * .8, 2.22, feet.z + .25).project(camera);
          expect(Math.abs(brim.x), [width, section, side, ms].join('/')).toBeLessThan(.985);
        }
      }
    }
  }
});

it('keeps both builders in the frame as they round the corner on a phone', () => {
  for (const [width, height] of [[320, 568], [360, 740], [390, 844]] as const) {
    const camera = new PerspectiveCamera(40, width / height, .4, 180);
    for (const section of [2, 3, 4]) {
      for (const rear of [false, true]) {
        frameBook(camera, bookView(section, width, height), rear, width, height);
        camera.updateMatrixWorld();
        for (const side of [-1, 1]) {
          const base = station(side, false, section === 4, rear);
          const from = { x: 0, y: section * 1.5 - 1, z: -4.6 * base.direction, yaw: 0, bend: 0 };
          const home = walkHome(base, from);
          for (let i = 0; i <= 40; i++) {
            const point = home.at(home.duration * i / 40);
            const face = new Vector3(point.x, point.y + base.size * 1.6, point.z).project(camera);
            expect(Math.abs(face.x), [width, section, side, i].join('/')).toBeLessThan(.92);
          }
        }
      }
    }
  }
});
