import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { BRICK_CATALOG_BY_KIND, CANONICAL_BLUEPRINT, SEEDED_SAMPLE_HOUSES, type PlacedBrick } from '@gingerbread/domain';
import { BuilderTrack } from '../three/builderTrack';
import { gridToWorldCenter } from '../three/coords';
import { liftPiece, station } from '../three/builderWalk';
import { HOVER_HEIGHT } from '../lib/brickFeedback';

function traverse(bricks: PlacedBrick[]) {
  const track = new BuilderTrack(-1);
  track.bricks = bricks;
  track.carry('delivery', liftPiece(track.base, 1000), 0);
  track.sample(0, false);
  const goal = new Vector3(-2, .5 + HOVER_HEIGHT, -3.5);
  const run = track.send('delivery', goal, 1);
  const steps = [];
  for (let frame = 0; frame <= 120; frame++) {
    const ms = run.duration * frame / 120;
    run.hold(run.at(ms), 1 + ms);
    steps.push(track.sample(1 + ms, false).feet);
  }
  for (let ms = 0; ms < 3500; ms += 16) steps.push(track.sample(2 + run.duration + ms, false).feet);
  return { steps, goal, base: track.base };
}

it('walks around a new wall in both directions and takes the shortcut once the wall is gone', () => {
  const wall: PlacedBrick[] = Array.from({ length: 6 }, (_, i) => ({
    brickId: 'w' + i, targetId: null, placedBy: 'B', placedAtSeq: 2 + i,
    brickKind: 'butter_brick', colorVariant: 'classic_gingerbread',
    rotation: 0, grid: { x: i % 2 ? 6 : 4, y: Math.floor(i / 2), z: 8 }, layer: 'walls',
  }));
  const { steps, goal, base } = traverse(wall);
  const through = ({ x, z, y }: typeof steps[number]) => x > -4.25 && x < .25 && z > -.25 && z < 1.25 && y < 3;
  expect(steps.find(through)).toBeUndefined();
  expect(traverse([]).steps.some(through)).toBe(true);
  const end = steps[120]!;
  expect(Math.hypot(end.x - goal.x, end.z - goal.z)).toBeLessThan(1.9);
  expect(steps.at(-1)).toMatchObject({ x: base.x, y: 0, z: base.z });
});

it('never uses an airborne pointer as a place for boots to stand', () => {
  const track = new BuilderTrack(1);
  const { x, z } = track.feet;
  track.carry('held', { position: new Vector3(18, 25, 3), yaw: 0 }, 100);
  const { feet } = track.sample(100, false);
  expect(feet).toMatchObject({ x, y: 0, z });
});

it('sets a ladder on the snow, works at roof height, then climbs back down before walking home', () => {
  const track = new BuilderTrack(1);
  track.carry('piece_8_7_11', liftPiece(track.base, 1000), 0);
  track.sample(0, false);
  const trip = track.send('piece_8_7_11', new Vector3(1, 7.5 + HOVER_HEIGHT, 3.5), 1);
  let climbs = 0;
  let descents = 0;
  let last = track.feet;
  function check() {
    const feet = track.feet;
    if (feet.y > .001) {
      // This test yard has no bricks. Every raised boot needs a real ladder.
      const post = track.ladders.find(p => p.bottom === 0 && p.top >= feet.y - .001 &&
        Math.hypot(p.x - feet.x, p.z - feet.z) < .01);
      expect(post, JSON.stringify(feet)).toBeDefined();
    }
    if (last.y + .01 < feet.y) climbs++;
    if (last.y > feet.y + .01) descents++;
    last = feet;
  }
  for (let i = 0; i <= 100; i++) {
    const ms = trip.duration * i / 100;
    trip.hold(trip.at(ms), ms + 1);
    track.sample(ms + 1, false);
    check();
  }
  expect(track.feet.y).toBeGreaterThanOrEqual(6.5);
  for (let ms = 0; ms < 3500; ms += 16) {
    track.sample(ms + trip.duration + 2, false);
    check();
  }
  expect(climbs).toBeGreaterThan(12);
  expect(descents).toBeGreaterThan(12);
  expect(track.feet.y).toBe(0);
  expect(track.ladders).toHaveLength(0);
});

it('finishes climbing down to collect a second piece even when the player taps straight away', () => {
  const track = new BuilderTrack(1);
  const trip = track.send('piece_8_7_11', new Vector3(1, 7.5 + HOVER_HEIGHT, 3.5), 1);
  trip.hold(trip.at(trip.duration), trip.duration + 1);
  const from = track.sample(trip.duration + 1, false).feet;
  const now = trip.duration + 2;
  const waiting = liftPiece(track.base, 0, from);
  track.carry('second', waiting, now);
  track.sample(now, false);
  const press = track.send('second', new Vector3(2, .5 + HOVER_HEIGHT, 2.5), now + 1);
  const early = press.at(press.duration * .05);
  expect(early.handsFree).toBeDefined();
  expect(early.position).toEqual(waiting.position);
  expect(early.handsFree!.y).toBeGreaterThan(0);
  expect(early.handsFree!.y).toBeLessThan(from.y);
  expect(press.at(press.duration).position.toArray()).toEqual([2, .5 + HOVER_HEIGHT, 2.5]);
});

it.each([
  { page: 4, rear: false, first: -1 },
  { page: 51, rear: true, first: 1 },
  { page: 105, rear: true, first: 1 },
])('gives the second carrier a path around the first on page $page', ({ page, rear, first }) => {
  const cottage = SEEDED_SAMPLE_HOUSES[0]!.placedBricks;
  const done = (page - 1) * 2;
  const builders = [new BuilderTrack(first), new BuilderTrack(-first)];
  const runs = builders.map((track, i) => {
    track.bricks = cottage.slice(0, done);
    track.partner = builders[1 - i];
    const side = track.base.side;
    const task = cottage[done + (side < 0 ? 0 : 1)]!;
    const { footprint } = BRICK_CATALOG_BY_KIND[task.brickKind];
    const at = new Vector3(...gridToWorldCenter(task.grid, footprint, task.rotation));
    at.y += HOVER_HEIGHT;
    track.moveTo(station(side, false, CANONICAL_BLUEPRINT[done]!.stage === 4, rear));
    track.carry(task.targetId!, liftPiece(track.base, 1000), 0);
    track.sample(0, false);
    return track.send(task.targetId!, at, 1);
  });
  const [a, b] = builders;
  for (const ladder of a!.ladders) {
    expect(b!.ladders.some(p => p.x === ladder.x && p.z === ladder.z)).toBe(false);
  }
  let clearance = Infinity;
  for (let t = 0; t <= Math.max(...runs.map(r => r.duration)); t += 15) {
    const x = runs[0]!.at(t).feet!;
    const y = runs[1]!.at(t).feet!;
    clearance = Math.min(clearance, Math.hypot(x.x - y.x, x.z - y.z, Math.max(0, Math.abs(x.y - y.y) - .8)));
  }
  expect(clearance).toBeGreaterThan(.65);
});
