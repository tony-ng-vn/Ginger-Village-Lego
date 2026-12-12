import type { RoomClock } from './roomClock';
import { useLayoutEffect, useState } from 'react';
import {
  CANONICAL_BLUEPRINT, type BuilderSlot, type BuilderPlotView, type PlacedBrick, type getBuildStep,
} from '@gingerbread/domain';

export const heartTargets = {
  A: CANONICAL_BLUEPRINT.find(t => t.brickKind === 'heart_left')!,
  B: CANONICAL_BLUEPRINT.find(t => t.brickKind === 'heart_right')!,
};

type Grip = 'empty' | 'held' | 'ready';
export interface HeartFrame {
  A: Grip;
  B: Grip;
  joining: boolean;
  savedAt: string;
  lit: boolean;
  onLight: () => void;
  onFinish: () => void;
}

export function useHeartPage(
  step: ReturnType<typeof getBuildStep>,
  pieces: readonly Pick<PlacedBrick, 'targetId'>[],
  plot: Pick<BuilderPlotView, 'viewerSlot' | 'updatedAt' | 'placedBricks'>,
  holding: boolean,
  partnerHolding: boolean,
  building: boolean,
  roomClock: RoomClock,
) {
  const { A: left, B: right } = heartTargets;
  const here = building && (step?.A?.targetId === left.targetId || step?.B?.targetId === right.targetId);
  const complete = pieces.some(b => b.targetId === left.targetId) &&
    pieces.some(b => b.targetId === right.targetId);

  // Only join on a transition we witnessed. A reload of an old house starts lit.
  const [phase, setPhase] = useState<'idle' | 'waiting' | 'lit'>('idle');
  useLayoutEffect(() => {
    if (here) setPhase('waiting');
    else if (!building || !complete) setPhase('idle');
  }, [here, building, complete]);

  const joining = building && complete && phase !== 'idle';
  const lit = complete && (!joining || phase === 'lit');
  function grip(slot: BuilderSlot): Grip {
    if (joining || !step?.[slot]) return 'ready';
    return (slot === plot.viewerSlot ? holding : partnerHolding) ? 'held' : 'empty';
  }

  const frame: HeartFrame | null = here || joining ? {
    A: grip('A'),
    B: grip('B'),
    joining, lit,
    savedAt: joining ? roomClock.windowTime(plot.placedBricks, plot.updatedAt) : plot.updatedAt,
    onLight: () => setPhase('lit'),
    onFinish: () => setPhase('idle'),
  } : null;
  return { frame, lit };
}

// Leave enough time for one hosted room poll. Late updates still get a short press.
export function pressDelay(savedAt: string, now: number, holdingMs = Infinity) {
  const age = now - Date.parse(savedAt);
  // A quick tap can commit both halves before the builders have left the snow.
  const walk = Math.max(0, 1250 - holdingMs);
  if (!Number.isFinite(age) || Math.abs(age) > 1500) return walk + 440;
  return walk + Math.min(660, Math.max(170, 650 - age));
}
