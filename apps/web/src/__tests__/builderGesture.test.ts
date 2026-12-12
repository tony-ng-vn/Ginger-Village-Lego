import { expect, it } from 'vitest';
import { builderAttention, builderGesture, cookieBlink } from '../three/builderGesture';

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
