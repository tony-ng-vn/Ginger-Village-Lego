import type { BuilderSlot, EmoteKind } from '@gingerbread/domain';
import { MathUtils } from 'three';

export interface BuilderReaction {
  readonly emote: EmoteKind;
  readonly createdAtMs: number;
}

export interface ActiveEmote extends BuilderReaction {
  readonly actorSlot: BuilderSlot;
}

export const reactionDurationMs = 3200;

const rest = { wave: 0, waveSwing: 0, cheer: 0, lift: 0, crouch: 0 };
const { clamp, smoothstep } = MathUtils;

export function builderReactionAge(reaction: BuilderReaction, now: number) {
  const elapsed = now - reaction.createdAtMs;
  return elapsed >= 0 && elapsed < reactionDurationMs ? elapsed / 1000 : undefined;
}

// A walking builder can cross the frame edge mid-gesture. Arc over the hat on the way in.
export function reactionOffset(side: number, projectedEdge: number) {
  const turn = smoothstep(projectedEdge * side, .72, 1);
  return { direction: side * (1 - 2 * turn), lift: 1.65 * 4 * turn * (1 - turn) };
}

function arc(age: number, start: number, end: number) {
  const progress = clamp((age - start) / (end - start), 0, 1);
  return 4 * progress * (1 - progress);
}

export function builderReactionPose(emote: EmoteKind, age: number, canMove: boolean) {
  if (!canMove || age <= 0) return rest;
  if (emote === 'wave' && age < 1.65) {
    return {
      ...rest,
      wave: smoothstep(age, 0, .25) * (1 - smoothstep(age, 1.17, 1.65)),
      waveSwing: Math.sin((age - .25) * Math.PI * 2 / .4),
    };
  }
  if (emote === 'cheer' && age < 1.43) {
    return {
      ...rest,
      cheer: smoothstep(age, .1, .28) * (1 - smoothstep(age, .98, 1.43)),
      lift: .33 * arc(age, .17, .55) + .24 * arc(age, .65, 1),
      crouch: .08 * arc(age, 0, .17) + .075 * arc(age, .55, .65) + .05 * arc(age, 1, 1.24),
    };
  }
  return rest;
}
