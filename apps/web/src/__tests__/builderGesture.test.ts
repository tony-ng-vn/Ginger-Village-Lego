import { expect, it } from 'vitest';
import { builderGesture } from '../three/builderGesture';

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
