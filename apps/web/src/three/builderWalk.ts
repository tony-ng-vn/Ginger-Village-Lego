import { MathUtils, Vector3 } from 'three';

const { lerp, smoothstep, clamp } = MathUtils;
const pi = Math.PI;

export interface Load {
  handsFree?: Stance;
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
  // The camera looks across the left eaves. Give that builder the near corner.
  const x = beside ? 6.34 : garden ? 4.7 : 3.14;
  const z = beside ? 2.35 - side * 1.52 : garden ? 7.15 : 6.44;
  return {
    side, face, direction, beside, garden,
    x: direction * side * x, z: direction * z,
    size: garden ? 1.12 : 1.38,
    stroll: garden ? .55 : 1.14,
    yaw: face - side * .48,
  };
}

export type Station = ReturnType<typeof station>;

export function turnTo(start: number, end: number, t: number) {
  const gap = end - start;
  return start + Math.atan2(Math.sin(gap), Math.cos(gap)) * t;
}

// The brick owns the pose. A drag, a tap and a delayed placement all use the same reach.
export function builderAt(load: Load, base: Station, row = 0): Stance {
  if (load.handsFree) return load.handsFree;
  const { position, yaw } = load;
  const height = base.size * .79;
  const offset = base.size * .88;
  // Leave space for the wafer and the studs underneath it. The arms finish the press.
  const support = row + .5;
  const reach = row ? smoothstep(position.y, 2, support) : 0;
  const standing = position.y - height;
  const y = Math.max(0, standing, Math.min(support, standing + height * reach));
  return {
    x: position.x - Math.sin(yaw) * offset,
    y,
    z: position.z - Math.cos(yaw) * offset,
    yaw,
    bend: clamp((y + height - position.y) / (row ? height : base.size * .48), 0, 1),
  };
}

export function liftPiece(base: Station, ms: number, start?: Stance, ground = .48): Load & { age: number } {
  const { direction, side, size, beside, garden } = base;
  // The loose piece stays on its own studs while a wandering builder comes back.
  const distance = start ? Math.hypot(start.x - base.x, start.y, start.z - base.z) : 0;
  const delay = distance < .08 ? 0 : Math.min(425, 100 + distance * 68);
  const age = clamp(ms - delay, 0, 1000);
  const lift = smoothstep(age, 45, 255);
  const carry = smoothstep(age, 220, 1000);
  const step = Math.sin(carry * pi);
  const x = base.x - direction * side * (beside ? .26 : garden ? .48 : .78);
  const z = base.z - direction * (beside ? 1.38 : garden ? .84 : 1.51);
  const yaw = base.yaw - side * .52 * step;
  const height = lerp(ground, size * .79, lift);
  const load: Load & { age: number } = {
    position: new Vector3(
      lerp(base.x, x, carry) + Math.sin(yaw) * size * .88,
      height + Math.sin(lift * pi) * .062 + step * .045,
      lerp(base.z, z, carry) + Math.cos(yaw) * size * .88,
    ),
    yaw,
    age,
  };
  if (start && ms < delay) {
    const home = walkHome(base, start);
    const t = ms / delay;
    const feet = home.at(t * home.duration);
    feet.bend = lerp(feet.bend, builderAt(load, base).bend, smoothstep(t, .61, 1));
    load.handsFree = feet;
  }
  return load;
}

export function carryScale(size: number, w: number, d: number, h: number) {
  return Math.min(1, size * 1.14 / Math.max(w, d), 1.25 / h);
}

// The tip of the frame extends below its one-stud brick.
export const halfHeight = 1.4;

export function liftHalf(base: Station, ms: number, hover: Vector3, start?: Stance, approach = 0) {
  const small = carryScale(base.size, 2, 1, 1);
  const ground = halfHeight * small;
  const pickup = liftPiece(base, ms, start, ground);
  // For a fast join the half can rise to meet a builder who is still up high.
  const raisedAt = 940;
  const catchUp = approach * raisedAt;
  const load = catchUp > pickup.age ? liftPiece(base, catchUp, undefined, ground) : pickup;
  const { age, position } = load;
  const rise = smoothstep(age, 220, raisedAt);
  const unfold = smoothstep(age, 220, 620);
  const scale = lerp(small, 1, unfold);
  if (base.beside) {
    // Carry around the corner before turning in toward the shared socket.
    const origin = base.x + Math.sin(base.yaw) * base.size * .88;
    position.x = lerp(origin, hover.x, smoothstep(age, 525, raisedAt));
    position.z = lerp(base.z + Math.cos(base.yaw) * base.size * .88, hover.z, smoothstep(age, 100, 540));
  } else {
    position.x = lerp(position.x, hover.x, rise);
    position.z = lerp(position.z, hover.z, rise);
  }
  position.y = Math.max(scale * halfHeight, lerp(position.y, hover.y, rise));
  return { ...load, scale, rise, unfold };
}

// Keep both faces beside the first light, then ride down together in front of the wall.
export function watchWindow(base: Station, joined: Load, seated: number): Stance {
  const feet = builderAt(joined, base);
  const back = smoothstep(seated, 100, 470);
  const descend = smoothstep(seated, 1110, 1950);
  const turn = smoothstep(seated, 100, 430);
  const glance = smoothstep(seated, 560, 840) - smoothstep(seated, 930, 1280);
  return {
    x: lerp(lerp(feet.x, base.side * 2.84, back), base.x, descend),
    y: (feet.y + .18 * Math.sin(Math.PI * back)) * (1 - descend),
    z: lerp(lerp(feet.z, 5.24, back), base.beside ? 5.24 : base.z, descend),
    yaw: turnTo(feet.yaw, base.yaw - base.side * .34 * glance, turn),
    bend: .18 * (smoothstep(seated, 740, 895) - smoothstep(seated, 895, 1060)),
  };
}

export function approachYaw(base: Station, point: Vector3) {
  if (Math.abs(point.z) >= 3.45) {
    const angle = point.z * base.direction > 0 ? 2.45 : .69;
    return base.face - base.side * angle;
  }
  if (Math.abs(point.x) >= 3.45) return -Math.sign(point.x) * pi / 2;
  return base.face - base.side * 2.16;
}

export const returnCorner = { x: 5.1, z: 4.5 };

// A rear wreath or light needs a path around the cottage, on the builder's side.
function around(base: Station, start: { x: number; z: number }, end: { x: number; z: number }) {
  if (Math.abs(start.z) < 4.25 || start.z * end.z >= 0 || Math.abs(end.z) < 4.25) return;
  const lane = base.side * base.direction * returnCorner.x;
  return (t: number) => {
    const across = smoothstep(t, 0, .27);
    const turn = smoothstep(t, .73, 1);
    // Cut the corner as soon as the boots clear the front wall.
    const corner = Math.sign(end.z) * returnCorner.z;
    return {
      x: lerp(lerp(start.x, lane, across), end.x, turn),
      z: lerp(lerp(start.z, corner, smoothstep(t, .22, .75)), end.z, turn),
    };
  };
}

// Both endpoints come from reusable frame buffers. The trip outlives the held mesh.
export function delivery(base: Station, load: Load, target: Vector3, still = false) {
  const start = load.position.clone();
  const destination = target.clone();
  const yaw = load.yaw;
  const distance = start.distanceTo(destination);
  // A room read can skip the departure entirely. Pace both routes from the same
  // front station even if one player stands beside the house or looks at the back.
  const reference = station(base.side, false, base.garden, false);
  const travel = liftPiece(reference, 1000).position.distanceTo(destination);
  const duration = still || distance < .15 ? 0 : Math.min(890, 160 + 71 * travel);
  const face = approachYaw(base, destination);
  const route = around(base, start, destination);
  const high = destination.y > 2.1;
  return {
    duration,
    at(ms: number): Load {
      const t = duration ? clamp(ms / duration, 0, 1) : 1;
      const path = smoothstep(t, 0, 1);
      const position = start.clone().lerp(destination, path);
      if (route) {
        const point = route(t);
        position.x = point.x;
        position.z = point.z;
      }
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
  const direction = distance < .02 ? base.yaw : Math.atan2(dx, dz);
  const route = around(base, from, base);
  const elevated = from.y > 2 && !route;
  const duration = clamp(330 + distance * 95, 340, 1500);
  return {
    duration,
    at(ms: number): Stance {
      const t = ms / duration;
      const walk = smoothstep(t, .09, .94);
      const yaw = turnTo(from.yaw, direction, smoothstep(t, .01, .31));
      const point = route?.(walk);
      const descent = smoothstep(t, elevated ? .75 : .42, .98);
      return {
        x: point?.x ?? lerp(from.x, base.x, walk),
        y: from.y * (1 - descent),
        z: point?.z ?? lerp(from.z, base.z, walk),
        yaw: turnTo(yaw, base.yaw, smoothstep(t, .73, 1)),
        bend: from.bend * (1 - smoothstep(t, 0, .22)),
      };
    },
  };
}
