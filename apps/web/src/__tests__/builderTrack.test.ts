import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { BuilderTrack } from '../three/builderTrack';
import { liftPiece, station } from '../three/builderWalk';

it('keeps a delivery in the mittens through contact, then walks back after release', () => {
  const track = new BuilderTrack(-1);
  const hand = liftPiece(track.base, 600);
  track.carry('first', hand, 1200);
  const run = track.send('first', new Vector3(-3, 1.22, -3.5), 1201);
  const before = track.sample(1201, false);
  expect(before.holding).toBe(true);
  const end = run.at(run.duration);
  run.hold(end, 1201 + run.duration);
  const placing = track.sample(1201 + run.duration, false);
  expect(placing.holding).toBe(true);
  expect(placing.feet.z).toBeLessThan(0);
  expect(track.sample(1225 + run.duration, false).holding).toBe(false);
  expect(track.sample(3000 + run.duration, false).feet.z).toBeCloseTo(track.base.z);
});

it('continues to the original studs when a save lands between the first two frames', () => {
  const track = new BuilderTrack(-1);
  track.moveTo(station(-1, true, false, false));
  const held = liftPiece(track.base, 1000);
  track.carry('ridge', held, 900);
  const hover = new Vector3(-1, 7.22, 2.5);
  // The carried mesh reuses its position buffer every frame.
  const buffer = hover.clone();
  const step = track.approach('ridge', buffer, 1000);
  buffer.copy(step.position);
  track.carry('ridge', step, 1000);
  const saved = track.send('ridge', hover, 1010);
  expect(saved.at(saved.duration / 2).position.y).toBeGreaterThan(held.position.y + 2);
  expect(saved.at(saved.duration).position.distanceTo(hover)).toBeLessThan(.001);
});

it('uses the same travel time when the room saves before the other screen sees a step', () => {
  const id = 'piece_10_0_4';
  const hover = new Vector3(3, 1.22, -3.5);
  const phone = new BuilderTrack(1);
  const laptop = new BuilderTrack(1);
  laptop.moveTo(station(1, true, false, false));
  for (const track of [phone, laptop]) track.carry(id, liftPiece(track.base, 1100), 900);
  phone.approach(id, hover, 1000);
  const local = phone.send(id, hover, 1080);
  const remote = laptop.send(id, hover, 1080);
  expect(local.duration + 80).toBeCloseTo(remote.duration);
  expect(remote.at(0).position).toEqual(laptop.position);
  expect(remote.at(remote.duration).position.distanceTo(hover)).toBeLessThan(.001);
});

it('catches up a late room read without skipping the first step or counting the same wait twice', () => {
  const clock = 1200;
  const track = new BuilderTrack(1);
  const hold = liftPiece(track.base, 1000);
  const hover = new Vector3(3, 1.22, -3.5);
  track.carry('far', hold, clock);
  const full = track.send('far', hover, clock);
  const late = track.send('far', hover, clock, 300);
  expect(late.duration).toBeCloseTo(full.duration - 300);
  expect(late.at(0).position).toEqual(hold.position);
  expect(late.at(late.duration).position.distanceTo(hover)).toBeLessThan(.001);
  const stale = track.send('far', hover, clock, 5000);
  expect(stale.duration).toBeGreaterThanOrEqual(full.duration / 2);
  track.approach('far', hover, clock);
  const step = track.approach('far', hover, clock + 400);
  const live = track.send('far', hover, clock + 400, 300);
  expect(live.duration).toBeCloseTo(full.duration - 400);
  expect(live.at(0).position).toEqual(step.position);
});

it('bends over the roof instead of sinking into the last row while pressing', () => {
  const track = new BuilderTrack(-1);
  const target = 'piece_6_6_10';
  const hover = new Vector3(-1, 7.22, 2.5);
  const held = liftPiece(track.base, 1100);
  track.carry(target, held, 50);
  expect(track.sample(50, false).feet.y).toBeCloseTo(0);
  const trip = track.send(target, hover, 60);
  const raised = trip.at(trip.duration);
  trip.hold(raised, 60 + trip.duration);
  const above = track.sample(60 + trip.duration, false);
  for (const height of [6.95, 6.68, 6.5]) {
    const point = hover.clone().setY(height);
    trip.hold({ position: point, yaw: raised.yaw }, 1000);
    const press = track.sample(1000, false);
    expect(press.feet.y).toBe(6);
    expect(press.feet.bend).toBeGreaterThan(above.feet.bend);
    expect(press.holding).toBe(true);
  }
  const returning = track.sample(1020, false);
  expect(returning.feet.y).toBe(6);
  expect(returning.holding).toBe(false);
});

it('finishes a released brick smoothly and leaves the next press at normal speed', () => {
  const track = new BuilderTrack(1);
  const destination = new Vector3(3, 7.22, -3.5);
  const run = track.send('first', destination, 1000);
  expect(run.flightTime(140)).toBe(140);
  track.carry('next', liftPiece(track.base, 300), 1160);
  expect(run.flightTime(160)).toBe(160);
  const between = run.flightTime(220);
  expect(between).toBeGreaterThan(220);
  expect(between).toBeLessThan(run.duration);
  const arrived = run.flightTime(310);
  expect(arrived).toBeGreaterThanOrEqual(run.duration);
  expect(run.at(arrived).position.distanceTo(destination)).toBeLessThan(.001);
  expect(run.flightTime(345) - arrived).toBeCloseTo(35);
  expect(track.send('next', destination, 1300).flightTime(400)).toBe(400);
});

it('keeps the natural timing if a new pickup starts just before the press', () => {
  const track = new BuilderTrack(-1);
  const run = track.send('first', new Vector3(-2, 2.22, 4), 400);
  track.carry('next', liftPiece(track.base, 150), 400 + run.duration - 40);
  for (const t of [run.duration - 40, run.duration, run.duration + 50]) {
    expect(run.flightTime(t)).toBe(t);
  }
});

it('never takes the next piece away to finish a previous snap', () => {
  const track = new BuilderTrack(1);
  const run = track.send('first', new Vector3(1, 8.22, 0), 400);
  const next = liftPiece(track.base, 400);
  track.carry('next', next, 500);
  run.hold(run.at(110), 510);
  expect(track.targetId).toBe('next');
  expect(track.position.toArray()).toEqual(next.position.toArray());
});

it('does not skate across the house on a camera change or leave a cancelled pickup suspended', () => {
  const track = new BuilderTrack(-1);
  const outbound = track.send('first', new Vector3(-2, 8.22, 4), 0);
  outbound.hold(outbound.at(outbound.duration), 80);
  expect(track.sample(80, false).feet.y).toBeGreaterThan(6);
  track.moveTo(station(-1, false, false, true));
  const next = track.sample(110, false);
  expect(next.holding).toBe(false);
  expect(next.feet.z).toBeLessThan(-4);
  expect(next.feet.y).toBe(0);
  track.carry('second', liftPiece(track.base, 240), 120);
  track.sample(120, true);
  expect(track.sample(140, true).feet.x).toBe(track.base.x);
});

it('returns a resting partner to their station and wakes for the next real pickup', () => {
  const track = new BuilderTrack(-1);
  track.sample(0, false);
  const wandering = track.sample(5600, false).feet;
  expect(wandering.x).toBeGreaterThan(track.base.x);
  expect(track.sample(5600, false, true).feet.x).toBeCloseTo(wandering.x);
  for (const time of [7100, 17000, 53000]) {
    const resting = track.sample(time, false, true);
    expect(resting.feet.x).toBeCloseTo(track.base.x);
    expect(resting.feet.z).toBeCloseTo(track.base.z);
    expect(resting.resting).toBe(true);
  }
  expect(track.sample(53100, false).resting).toBe(false);
  expect(track.sample(53120, false).feet.x).toBeCloseTo(track.base.x);
  track.carry('new', liftPiece(track.base, 650), 53200);
  expect(track.sample(53200, false)).toMatchObject({ resting: false, holding: true });
});
