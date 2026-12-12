import { useCallback, useEffect, useRef, useState } from 'react';
import { CANONICAL_BLUEPRINT, type PlacedBrick } from '@gingerbread/domain';
import { cozyAudio } from './audio';
import type { MovingBricks } from './brickFeedback';

type Piece = Pick<PlacedBrick, 'brickId' | 'targetId'>;
const rugTarget = CANONICAL_BLUEPRINT.find(t => t.brickKind === 'festive_rug')!.targetId;
const fireTarget = CANONICAL_BLUEPRINT.find(t => t.brickKind === 'hearth_fireplace')!.targetId;

export function useFirstFire(pieces: readonly Piece[], moving: MovingBricks, replaying: boolean) {
  const rug = pieces.find(p => p.targetId === rugTarget)?.brickId;
  const fire = pieces.find(p => p.targetId === fireTarget)?.brickId;
  const [arrived, setArrived] = useState<{ rug?: string; fire?: string }>({});
  const [message, setMessage] = useState<string | null>(null);
  const lastFire = useRef<string | null>(null);
  const seat = useCallback(({ brickId, targetId }: Piece) => {
    if (targetId === fireTarget) setArrived(prev => ({ ...prev, fire: brickId }));
    if (targetId === rugTarget) setArrived(prev => ({ ...prev, rug: brickId }));
  }, []);

  // Restored bricks have no flight. Older houses have no paired rug target.
  const ready = fire && rug && (!moving[fire] || arrived.fire === fire)
    && (!moving[rug] || arrived.rug === rug);
  const pair = ready ? JSON.stringify([fire, rug]) : null;
  const landing = Boolean(fire && moving[fire] || rug && moving[rug]);

  useEffect(() => {
    if (lastFire.current === pair) return;
    lastFire.current = pair;
    if (pair && landing && !replaying) {
      cozyAudio.playFirstFire();
      setMessage(pair);
    } else {
      setMessage(null);
    }
  }, [pair, landing, replaying]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 2800);
    return () => window.clearTimeout(timer);
  }, [message]);

  return { lit: !fire || Boolean(pair), announce: !replaying && !!pair && pair === message, seat };
}
