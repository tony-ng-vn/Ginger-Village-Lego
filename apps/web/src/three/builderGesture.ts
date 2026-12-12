import { MathUtils } from 'three';
import type { BuilderSlot } from '@gingerbread/domain';

export interface LastPress {
  slot: BuilderSlot;
  time: number;
}

const rest = { nod: 0, turn: 0, cheer: 0, blink: 0 };

function beat(t: number, start: number, peak: number, end: number) {
  return MathUtils.smoothstep(t, start, peak) * (1 - MathUtils.smoothstep(t, peak, end));
}

// The builder follows the press down. Their friend looks over first, then raises a mitten.
export function builderGesture(seconds: number, mine: boolean, still: boolean) {
  if (still || seconds <= 0 || seconds >= 1.28) return rest;
  const turnAt = mine ? .17 : .03;
  return {
    nod: mine ? beat(seconds, 0, .11, .29) : beat(seconds, .15, .25, .4),
    turn: beat(seconds, turnAt, turnAt + .28, 1.28),
    cheer: mine ? beat(seconds, .32, .54, .89) * .5 : beat(seconds, .24, .46, .91),
    blink: beat(seconds, turnAt, turnAt + .065, turnAt + .144),
  };
}
