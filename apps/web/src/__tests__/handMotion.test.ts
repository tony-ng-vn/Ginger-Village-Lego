import { expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { followHand, holdAboveBook, landingFrom } from '../three/handMotion';

it('rounds the corner of a drag and never plays overlapping samples backwards', () => {
  const follow = followHand();
  const position = new Vector3(-3, 0.5, -3.5);
  const first = [[1, 2, 0], [2, 2, 0], [2, 2, 1]] as const;
  follow(position, first, 0, false);
  expect(position.toArray()).toEqual(first[0]);
  follow(position, first, 65, false);
  expect(position.x).toBeGreaterThan(1.5);
  expect(position.z).toBeLessThan(0.5);
  follow(position, first, 150, false);
  expect(position.toArray()).toEqual([2, 2, 1]);
  const next = [...first, [2, 2, 2], [2, 2, 3]] as const;
  follow(position, next, 155, false);
  follow(position, next, 194, false);
  expect(position.z).toBeGreaterThan(1);
  expect(position.x).toBe(2);
  follow(position, next, 195, true);
  expect(position.toArray()).toEqual([2, 2, 3]);
});

it('finishes the last reach above the studs before pressing, even if a fast tap beat the hand update', () => {
  const studs = new Vector3(2, 1.22, 4);
  const hand = new Vector3(-3, 2, 1);
  const landing = landingFrom(studs, hand, 'A');
  const point = new Vector3();
  landing.move(point, 0);
  expect(point.toArray()).toEqual(hand.toArray());
  hand.set(8, 8, 8);
  landing.move(point, landing.duration / 2);
  expect(point.x).toBeCloseTo(-0.5);
  expect(point.y).toBeGreaterThan(studs.y);
  landing.move(point, landing.duration);
  expect(point.toArray()).toEqual(studs.toArray());
  expect(landingFrom(studs, studs, 'B').duration).toBe(0);
  const fast = landingFrom(studs, null, 'B');
  fast.move(point, 0);
  expect(point.x).toBeGreaterThan(studs.x);
  fast.move(point, 250);
  expect(point.toArray()).toEqual(studs.toArray());
});

it('holds both pieces clear of the floor and the book when builders face opposite walls', () => {
  for (const [width, height] of [[390, 844], [740, 360], [1280, 800]] as const) {
    const camera = new PerspectiveCamera(40, width / height, 0.4, 180);
    for (const back of [1, -1]) {
      camera.position.set(4 * back, 15, 19 * back);
      camera.lookAt(0, 2, 0);
      camera.updateMatrixWorld();
      for (const side of [-1, 1] as const) {
        const point = new Vector3();
        holdAboveBook(point, camera, side, width, height);
        expect(point.y).toBeGreaterThan(1.2);
        expect(point.z * back).toBeGreaterThan(3.5);
        const projected = point.project(camera);
        expect(projected.x * side).toBeGreaterThan(0.18);
        expect(projected.x * side).toBeLessThan(0.6);
        expect((1 - projected.y) * height / 2).toBeLessThan(height - (height <= 560 ? 113 : 195));
      }
    }
  }
});

it('follows a fresh sample on every frame without falling behind a continuous drag', () => {
  const follow = followHand();
  const position = new Vector3();
  for (let i = 0; i < 40; i++) {
    follow(position, [[i / 5, 2, 1]], i * 16.7, false);
    expect(position.x).toBeCloseTo(i / 5);
  }
});

it('leaves room for the builders to look over the held bricks on a tall phone', () => {
  const camera = new PerspectiveCamera(40, 390 / 844, .4, 180);
  camera.position.set(1, 23, 26);
  camera.lookAt(0, .65, 0);
  camera.updateMatrixWorld();
  const hand = new Vector3();
  holdAboveBook(hand, camera, -1, 390, 844);
  const center = (1 - hand.project(camera).y) * 422;
  expect(center).toBeGreaterThan(584);
  expect(center).toBeLessThan(615);
});
