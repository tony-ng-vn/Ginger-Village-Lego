import { useCallback, useRef, useState } from 'react';
import type { BrickCarry, BuilderCursorState } from '@gingerbread/domain';

export interface PartnerGrip {
  grip: BrickCarry['grip'];
  points: { current: BrickCarry['points'] };
}
export type PartnerHand = Omit<BuilderCursorState, 'carry'> & { carry?: PartnerGrip };

export function usePartnerHand() {
  const [cursor, setCursor] = useState<PartnerHand | null>(null);
  const hand = useRef<PartnerHand | null>(null);

  const update = useCallback((next: BuilderCursorState | null) => {
    const previous = hand.current;
    if (!next) {
      hand.current = null;
      setCursor(null);
      return;
    }
    // While the same piece is moving, only its animation loop needs the new samples.
    if (next.targetId && previous?.targetId === next.targetId &&
        previous.carry?.grip === 'drag' && next.carry?.grip === 'drag') {
      previous.carry.points.current = next.carry.points;
      return;
    }
    const { carry, ...rest } = next;
    hand.current = carry ? { ...rest, carry: { grip: carry.grip, points: { current: carry.points } } } : rest;
    setCursor(hand.current);
  }, []);
  return { cursor, update };
}
