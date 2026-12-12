import { expect, it } from 'vitest';
import { builderAttention, builderGesture, builderSeatGesture, cookieBlink, type LastPress } from '../three/builderGesture';

it('lets the other builder answer the click, then settles both before the next page', () => {
  const atRest = { nod: 0, turn: 0, cheer: 0, blink: 0 };
  const actor = builderGesture(0.11, true, false);
  const friend = builderGesture(0.11, false, false);
  expect(actor.nod).toBeGreaterThan(friend.nod);
  expect(friend.turn).toBeGreaterThan(actor.turn);
  expect(friend.cheer).toBe(0);
  expect(builderGesture(0.45, false, false).cheer).toBeGreaterThan(0);
  for (const mine of [true, false]) {
    expect(builderGesture(1.6, mine, false)).toEqual(atRest);
    expect(builderGesture(0.45, mine, true)).toEqual(atRest);
    expect(builderGesture(-0.5, mine, false)).toEqual(atRest);
  }
});

it('gives both builders their own nod and one shared look when they seat together', () => {
  const press: LastPress = { slot: 'B', time: 1000, times: { A: 1000, B: 1000 } };
  const ruby = builderSeatGesture(press, 'A', 1110, false);
  const mint = builderSeatGesture(press, 'B', 1110, false);
  expect(ruby.nod).toBe(builderGesture(.11, true, false).nod);
  expect(mint.nod).toBe(ruby.nod);

  const celebration = builderSeatGesture(press, 'A', 1390, false);
  expect(celebration.nod).toBe(0);
  expect(celebration.turn).toBeGreaterThan(0);
  expect(celebration.cheer).toBeGreaterThan(0);
  expect(builderSeatGesture(press, 'B', 1390, false)).toEqual(celebration);
  expect(builderSeatGesture(press, 'A', 2280, false)).toEqual(builderGesture(0, true, false));
});

it('lets the first nod finish on time when the second brick seats a little later', () => {
  const press: LastPress = { slot: 'A', time: 1200, times: { A: 1200, B: 1000 } };
  const earlier = builderSeatGesture(press, 'B', 1240, false);
  const later = builderSeatGesture(press, 'A', 1240, false);
  expect(earlier.nod).toBe(builderGesture(.24, true, false).nod);
  expect(later.nod).toBe(builderGesture(.04, true, false).nod);
  expect(builderSeatGesture(press, 'B', 1310, false).nod).toBe(0);
  expect(builderSeatGesture(press, 'A', 1310, false).nod).toBeGreaterThan(0);
  expect(builderSeatGesture(press, 'B', 1590, false))
    .toEqual(builderSeatGesture(press, 'A', 1590, false));
});

it('shares the reaction through 430 ms and uses the single reaction for wider gaps', () => {
  const press: LastPress = { slot: 'B', time: 430, times: { A: 0, B: 430 } };
  expect(builderSeatGesture(press, 'A', 820, false)).toEqual(builderSeatGesture(press, 'B', 820, false));

  const late: LastPress = { slot: 'B', time: 431, times: { A: 0, B: 431 } };
  expect(builderSeatGesture(late, 'A', 821, false)).toEqual(builderGesture(.39, false, false));
  expect(builderSeatGesture(late, 'B', 821, false)).toEqual(builderGesture(.39, true, false));
});

it('keeps reduced motion still even when both builders seat together', () => {
  const press: LastPress = { slot: 'B', time: 1000, times: { A: 1000, B: 1000 } };
  for (const slot of ['A', 'B'] as const) {
    expect(builderSeatGesture(press, slot, 1110, true)).toEqual(builderGesture(0, true, false));
    expect(builderSeatGesture(press, slot, 1390, true)).toEqual(builderGesture(0, true, false));
  }
});

it('lets the next pickup cut the shared celebration while the seating nod finishes', () => {
  const press: LastPress = { slot: 'B', time: 1000, times: { A: 1000, B: 1000 } };
  const interrupted = builderSeatGesture(press, 'A', 1210, false, false);
  expect(interrupted.nod).toBe(builderGesture(.21, true, false).nod);
  expect(interrupted.turn).toBe(0);
  expect(interrupted.cheer).toBe(0);
  expect(builderSeatGesture(press, 'A', 1390, false, false)).toEqual(builderGesture(0, true, false));
});

it('supports a legacy press and a press with only one recorded seat', () => {
  const press: LastPress = { slot: 'B', time: 1000 };
  for (const event of [press, { ...press, times: { B: 1000 } }]) {
    expect(builderSeatGesture(event, 'A', 1390, false)).toEqual(builderGesture(.39, false, false));
    expect(builderSeatGesture(event, 'B', 1390, false)).toEqual(builderGesture(.39, true, false));
  }
});

it('looks toward a partner lifting a piece and settles into watching the work', () => {
  const idle = builderGesture(1.6, false, false);
  const settled = builderAttention(idle, 0, false, false, false);
  const pickup = builderAttention(idle, .5, true, false, false);
  const watching = builderAttention(idle, 1, true, false, false);
  const release = builderAttention(idle, .5, false, false, false);

  expect(pickup.glance).toBeGreaterThan(settled.glance);
  expect(pickup.dip).toBeGreaterThan(watching.dip);
  expect(release.dip).toBeLessThan(pickup.dip);
  expect(watching.turn).toBeGreaterThan(release.turn);
  expect(release.turn).toBeGreaterThan(settled.turn);
});

it('gives a held piece priority and keeps the reduced-motion gaze steady', () => {
  const idle = builderGesture(1.6, false, false);
  const placement = builderGesture(.3, false, false);

  expect(builderAttention(placement, 1, true, true, false))
    .toEqual(builderAttention(idle, 0, false, true, false));
  expect(builderAttention(placement, 1, true, false, true))
    .toEqual(builderAttention(idle, 0, false, false, true));
  expect(builderAttention(placement, 0, false, false, false).turn)
    .toBeGreaterThan(builderAttention(idle, 0, false, false, false).turn);
});

it('blinks in short staggered beats and keeps eyes open with reduced motion', () => {
  const times = Array.from({ length: 600 }, (_, index) => index / 50);
  const ruby = times.map(time => cookieBlink(time, -1, false));
  const mint = times.map(time => cookieBlink(time, 1, false));

  for (const blinks of [ruby, mint]) {
    expect(Math.max(...blinks)).toBeGreaterThan(.9);
    expect(blinks.filter(amount => amount > 0).length).toBeLessThan(times.length * .07);
  }
  expect(ruby.some((amount, index) => amount > .9 && mint[index] === 0)).toBe(true);
  expect(mint.some((amount, index) => amount > .9 && ruby[index] === 0)).toBe(true);
  expect(times.every(time => cookieBlink(time, -1, true) === 0)).toBe(true);
});
