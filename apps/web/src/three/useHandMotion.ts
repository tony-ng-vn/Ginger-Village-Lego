import { useMemo, useRef } from 'react';
import type { BrickCarry } from '@gingerbread/domain';
import type { Vector3 } from 'three';
import type { Hand } from './CarriedBrick';
import { followHand } from './handMotion';

export type ShareCarry = (carry: BrickCarry) => void;

// Share the position of the model, never the pointer or the dimensions of its screen.
export function useHandMotion(share?: ShareCarry) {
  const follow = useMemo(followHand, []);
  const sent = useRef<{ time: number; grip: BrickCarry['grip']; point: number[] } | null>(null);
  function publish(position: Vector3, pointer: Hand['current'], now: number, walking = false) {
    if (!share) return;
    const grip = pointer?.aligned ? 'aligned' : walking || pointer?.releasedAt === null ? 'drag' : 'held';
    const last = sent.current;
    if (last?.grip === grip && (grip !== 'drag' || now - last.time < 15)) return;
    const rounded = (n: number) => Math.round(n * 100) / 100;
    const point: [number, number, number] = [rounded(position.x), rounded(position.y), rounded(position.z)];
    if (last?.grip === grip && point.every((value, i) => last.point[i] === value)) return;
    sent.current = { time: now, grip, point };
    share({ grip, points: grip === 'drag' ? [point] : [] });
  }
  return { follow, publish };
}
