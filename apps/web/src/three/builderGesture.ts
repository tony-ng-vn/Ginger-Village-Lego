import { MathUtils } from 'three';
import type { BuilderSlot } from '@gingerbread/domain';

export interface LastPress {
  slot: BuilderSlot;
  time: number;
  times?: Partial<Record<BuilderSlot, number>>;
}

const rest = { nod: 0, turn: 0, cheer: 0, blink: 0 };
export const seatGestureSeconds = 1.28;
const sharedSeatWindowMs = 430;
const sharedLookEnd = 1.05;

function beat(t: number, start: number, peak: number, end: number) {
  return MathUtils.smoothstep(t, start, peak) * (1 - MathUtils.smoothstep(t, peak, end));
}

function seatNod(seconds: number) {
  return beat(seconds, 0, .11, .29);
}

// The builder follows the press down. Their friend looks over first, then raises a mitten.
export function builderGesture(seconds: number, mine: boolean, still: boolean) {
  if (still || seconds <= 0 || seconds >= seatGestureSeconds) return rest;
  const turnAt = mine ? .17 : .03;
  return {
    nod: mine ? seatNod(seconds) : beat(seconds, .15, .25, .4),
    turn: beat(seconds, turnAt, turnAt + .28, seatGestureSeconds),
    cheer: mine ? beat(seconds, .32, .54, .89) * .5 : beat(seconds, .24, .46, .91),
    blink: beat(seconds, turnAt, turnAt + .065, turnAt + .144),
  };
}

type SeatGesture = ReturnType<typeof builderGesture> & { sharedLean?: number };

export function builderSeatGesture(
  press: LastPress, slot: BuilderSlot, now: number, still: boolean, share = true,
): SeatGesture {
  const age = (now - press.time) / 1000;
  if (still || age < 0 || age >= seatGestureSeconds) return rest;

  const mine = press.slot === slot;
  const earlier = press.times?.[press.slot === 'A' ? 'B' : 'A'];
  if (earlier === undefined || earlier > press.time || press.time - earlier > sharedSeatWindowMs) {
    return builderGesture(age, mine, false);
  }

  // Each nod follows its own seat. Both builders start the look on the later seat.
  const ownAge = mine ? age : (now - earlier) / 1000;
  const nod = seatNod(ownAge);
  if (!share || age >= sharedLookEnd) return nod ? { ...rest, nod } : rest;

  const { lerp, smoothstep } = MathUtils;
  const turn = smoothstep(age, .035, .29) * (1 - smoothstep(age, .54, sharedLookEnd));
  const cheer = .34 * beat(age, .17, .36, .76);
  const shared = { nod, turn, cheer, blink: 0, sharedLean: .078 * turn };
  if (mine || earlier === press.time || age >= .14) return shared;

  // If the first builder has already started to react, ease that pose into the shared look.
  const first = builderGesture(ownAge, true, false);
  const blend = smoothstep(age, 0, .14);
  shared.turn = lerp(first.turn, turn, blend);
  shared.cheer = lerp(first.cheer, cheer, blend);
  shared.blink = first.blink * (1 - blend);
  return shared;
}

const idleAttention = { turn: .07, glance: .016, dip: 0 };
const loadAttention = { turn: .03, glance: 0, dip: .085 };

export function builderAttention(
  gesture: ReturnType<typeof builderGesture>, watch: number, partnerHolding: boolean, holding: boolean, still: boolean,
) {
  if (still) return idleAttention;
  if (holding) return loadAttention;

  // The pickup draws a brief head dip. The gaze lingers until the piece is set down.
  const pickup = partnerHolding ? 4 * watch * (1 - watch) : 0;
  return {
    turn: idleAttention.turn + .24 * watch + .24 * gesture.turn,
    glance: idleAttention.glance + .063 * watch + .04 * gesture.turn,
    dip: .055 * watch + .115 * pickup + .23 * gesture.nod,
  };
}

export function cookieBlink(seconds: number, side: number, still: boolean) {
  if (still) return 0;
  const t = (seconds + (side < 0 ? 0 : 2.35)) % (side < 0 ? 11.9 : 12.8);
  return Math.max(beat(t, 1.88, 1.94, 2.08), beat(t, 6.61, 6.67, 6.81));
}
