import { MathUtils, Vector3, type Camera } from 'three';
import type { BrickCarry, BuilderSlot } from '@gingerbread/domain';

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
      // The mesh mounts at its socket. Its first visible frame belongs at the pickup.
      if (!last) position.set(...points[0]!);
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
    // Single samples are live frames. Restarting a tween every frame freezes the hand.
    const duration = points.length === 1 ? 0 : Math.min(110, 33 * count);
    if (still || now - since >= duration) {
      position.set(...tip);
      return;
    }
    const t = count * (now - since) / duration;
    const index = Math.floor(t);
    if (!index) position.copy(start);
    else position.set(...points[offset + index - 1]!);
    position.lerp(next.set(...points[offset + index]!), t - index);
  };
}

export interface GripPose {
  targetId: string;
  position: Vector3;
  time: number;
}

export function landingFrom(hover: Vector3, hand: Vector3 | null, slot: BuilderSlot) {
  // A quick tap can arrive as a placement before the other screen sees the pickup.
  const start = hand?.clone() ?? hover.clone().add(new Vector3(slot === 'A' ? -1.8 : 1.8, 1.2, 1.6));
  const distance = start.distanceTo(hover);
  const duration = distance < 0.12 ? 0 : Math.min(150, 60 + distance * 26);
  return {
    duration,
    move(position: Vector3, elapsed: number) {
      if (elapsed >= duration) {
        position.copy(hover);
        return;
      }
      const t = MathUtils.smoothstep(elapsed, 0, duration);
      position.lerpVectors(start, hover, t);
      position.y += Math.sin(t * Math.PI) * Math.min(0.76, distance * 0.25);
    },
  };
}

// On a tap the two builders hold their pieces on opposite sides of the open book.
// Use camera depth so a far-side wall never hides a piece or gives away a puzzle.
export function holdAboveBook(point: Vector3, camera: Camera, side: number, width: number, height: number) {
  const distance = Math.hypot(camera.position.x, camera.position.y - 2, camera.position.z);
  const depth = distance * 0.66;
  const z = point.set(0, 0, -depth).applyMatrix4(camera.projectionMatrix).z;
  const page = height <= 560 ? 143 : 236;
  const y = Math.min(width < height ? .72 : .65, 1 - page / height);
  point.set(side * Math.min(0.39, 0.56 * height / width), 1 - 2 * y, z).unproject(camera);
}
