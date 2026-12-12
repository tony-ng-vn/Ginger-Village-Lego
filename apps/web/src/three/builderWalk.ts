import { MathUtils, Vector3 } from 'three';

const { lerp, smoothstep, clamp } = MathUtils;
const pi = Math.PI;

export interface Load {
  position: Vector3;
  yaw: number;
}

export interface Stance {
  x: number;
  y: number;
  z: number;
  yaw: number;
  bend: number;
}

export function wideTable(width: number, height: number) {
  return width >= height * .7;
}

export function station(side: number, wide: boolean, garden: boolean, rear: boolean) {
  const face = rear ? pi : 0;
  const direction = rear ? -1 : 1;
  const beside = wide && !garden;
  const x = beside ? 5.74 : garden ? 4.7 : 3.14;
  const z = beside ? 1.67 - side * 1.54 : garden ? 7.15 : 6.44;
  return {
    side, face, direction, beside, garden,
    x: direction * side * x, z: direction * z,
    size: garden ? 1.12 : 1.38,
    yaw: face - side * .48,
  };
}

export type Station = ReturnType<typeof station>;

export function turnTo(start: number, end: number, t: number) {
  const gap = end - start;
  return start + Math.atan2(Math.sin(gap), Math.cos(gap)) * t;
}

// The brick owns the pose. A drag, a tap and a delayed placement all use the same reach.
export function builderAt(load: Load, base: Station): Stance {
  const { position, yaw } = load;
  const height = base.size * .79;
  const offset = base.size * .88;
  return {
    x: position.x - Math.sin(yaw) * offset,
    y: Math.max(0, position.y - height),
    z: position.z - Math.cos(yaw) * offset,
    yaw,
    bend: clamp((height - position.y) / (base.size * .48), 0, 1),
  };
}

export function liftPiece(base: Station, ms: number, start?: Stance): Load {
  const { direction, side, size, beside, garden } = base;
  const lift = smoothstep(ms, 45, 255);
  const carry = smoothstep(ms, 220, 1000);
  const step = Math.sin(carry * pi);
  const x = base.x - direction * side * (beside ? .26 : garden ? .48 : .78);
  const z = base.z - direction * (beside ? 2.18 : garden ? .84 : 1.51);
  const yaw = turnTo(start?.yaw ?? base.yaw, base.yaw, lift) - side * .52 * step;
  const height = lerp((start?.y ?? 0) + .48, size * .79, lift);
  return {
    position: new Vector3(
      lerp(start?.x ?? base.x, x, carry) + Math.sin(yaw) * size * .88,
      height + Math.sin(lift * pi) * .062 + step * .045,
      lerp(start?.z ?? base.z, z, carry) + Math.cos(yaw) * size * .88,
    ),
    yaw,
  };
}

// Take a snapshot before React replaces the held model with the placed brick.
// A new pickup can then start immediately without pulling the previous brick back.
export function delivery(base: Station, load: Load, destination: Vector3, still = false) {
  const start = load.position.clone();
  const yaw = load.yaw;
  const distance = start.distanceTo(destination);
  const duration = still || distance < .15 ? 0 : Math.min(890, 160 + 71 * distance);
  const face = base.face - base.side * 2.16;
  const high = destination.y > 2.1;
  return {
    duration,
    at(ms: number): Load {
      const t = duration ? clamp(ms / duration, 0, 1) : 1;
      const path = smoothstep(t, 0, 1);
      const position = start.clone().lerp(destination, path);
      // Rise outside the wall first so the piece clears the sill on its way across.
      const rise = high ? smoothstep(t, 0, .67) : path;
      position.y = lerp(start.y, destination.y, rise) + Math.sin(path * pi) *
        Math.min(high ? .76 : .11, distance * .18);
      return { position, yaw: turnTo(yaw, face, smoothstep(t, 0, .66)) };
    },
  };
}

export function walkHome(base: Station, from: Stance) {
  const dx = base.x - from.x;
  const dz = base.z - from.z;
  const distance = Math.hypot(dx, dz, from.y);
  const direction = Math.atan2(dx, dz);
  const duration = clamp(330 + distance * 95, 340, 1500);
  return {
    duration,
    at(ms: number): Stance {
      const t = ms / duration;
      const walk = smoothstep(t, .09, .94);
      const yaw = turnTo(from.yaw, direction, smoothstep(t, .01, .31));
      return {
        x: lerp(from.x, base.x, walk),
        y: from.y * (1 - smoothstep(t, .42, .97)),
        z: lerp(from.z, base.z, walk),
        yaw: turnTo(yaw, base.yaw, smoothstep(t, .73, 1)),
        bend: from.bend * (1 - smoothstep(t, 0, .22)),
      };
    },
  };
}
