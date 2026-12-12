import { Vector3 } from 'three';
import type { BrickCarry } from '@gingerbread/domain';

type Trail = BrickCarry['points'];

// A phone may receive a whole bend in one response. Play just the unseen part,
// starting at the position currently on screen, and never queue a slow connection.
export function followHand() {
  const start = new Vector3();
  const next = new Vector3();
  let last: Trail | undefined;
  let offset = 0;
  let since = 0;
  return (position: Vector3, points: Trail, now: number, still: boolean) => {
    const tip = points.at(-1);
    if (!tip) return;
    if (last !== points) {
      start.copy(position);
      since = now;
      offset = 0;
      const previous = last?.at(-1);
      if (previous) {
        for (let i = 0; i < points.length; i++) {
          if (points[i]!.every((n, j) => n === previous[j])) offset = i + 1;
        }
      }
      last = points;
    }
    const count = points.length - offset;
    const t = count * (now - since) / Math.min(110, 33 * count);
    if (still || !count || t >= count) {
      position.set(...tip);
      return;
    }
    const index = Math.floor(t);
    if (!index) position.copy(start);
    else position.set(...points[offset + index - 1]!);
    position.lerp(next.set(...points[offset + index]!), t - index);
  };
}
