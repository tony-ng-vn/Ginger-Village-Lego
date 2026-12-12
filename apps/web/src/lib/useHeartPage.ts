import { useLayoutEffect, useState } from 'react';
import {
  CANONICAL_BLUEPRINT, type BuilderSlot, type PlacedBrick, type getBuildStep,
} from '@gingerbread/domain';

const left = CANONICAL_BLUEPRINT.find(t => t.brickKind === 'heart_left')!;
const right = CANONICAL_BLUEPRINT.find(t => t.brickKind === 'heart_right')!;

type Grip = 'empty' | 'held' | 'ready';
export interface HeartFrame {
  A: Grip;
  B: Grip;
  joining: boolean;
  onLight: () => void;
  onFinish: () => void;
}

export function useHeartPage(
  step: ReturnType<typeof getBuildStep>,
  pieces: readonly Pick<PlacedBrick, 'targetId'>[],
  viewer: BuilderSlot,
  holding: boolean,
  partnerHolding: boolean,
  building: boolean,
) {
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
    return (slot === viewer ? holding : partnerHolding) ? 'held' : 'empty';
  }

  const frame: HeartFrame | null = here || joining ? {
    A: grip('A'),
    B: grip('B'),
    joining,
    onLight: () => setPhase('lit'),
    onFinish: () => setPhase('idle'),
  } : null;
  return { frame, lit };
}
