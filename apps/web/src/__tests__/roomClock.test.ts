import { expect, it } from 'vitest';
import { RoomClock } from '../lib/roomClock';

const when = (ms: number) => new Date(ms).toISOString();
const left = { brickKind: 'heart_left', placedAtSeq: 183 } as const;
const right = { brickKind: 'heart_right', placedAtSeq: 184 } as const;

it('uses the later placement even if an earlier reply arrives last or a replay changes the room time', () => {
  const clock = new RoomClock();
  clock.record(right, when(10000));
  clock.record(left, when(9000));
  expect(clock.windowTime([left, right], when(10350))).toBe(when(10000));
  expect(clock.windowTime([left, { ...right, placedAtSeq: 186 }], when(11000))).toBe(when(11000));
});

it('learns the phone clock from saved moves, favoring a quick trip over a stalled response', () => {
  const clock = new RoomClock();
  clock.record(left, when(10000), 10575, 10625);
  clock.record(right, when(11000), 11590, 12300);
  expect(clock.windowTime([right, left], when(11440))).toBe(when(11600));
  clock.record(left, 'bad time', 20000, 20010);
  expect(clock.windowTime([left, right], when(11440))).toBe(when(11600));
});

it('relearns the offset when the clock changes and discards impossible timings', () => {
  const clock = new RoomClock();
  clock.record(left, when(10000), 10575, 10625);
  clock.record(right, when(11000), 10650, 10750);
  clock.record(right, when(11000), 10900, 10500);
  expect(clock.windowTime([left, right], when(11900))).toBe(when(10700));
});

it('times a fresh placement on the local clock and leaves old or future events at normal speed', () => {
  const clock = new RoomClock();
  expect(clock.deliveryDelay(when(10000), 10230)).toBe(230);
  clock.record(left, when(10000), 10575, 10625);
  expect(clock.deliveryDelay(when(11000), 11830)).toBe(230);
  expect(clock.deliveryDelay(when(11000), 11510)).toBe(0);
  expect(clock.deliveryDelay(when(11000), 16500)).toBe(0);
  expect(clock.deliveryDelay('invalid', 11000)).toBe(0);
});
