import { clearLoad, footPath, ground, turnTo, workFace, type Footing } from './workPath';
import { HOVER_HEIGHT } from '../lib/brickFeedback';
import { MathUtils, Vector3 } from 'three';

const { lerp, smoothstep, clamp } = MathUtils;
const pi = Math.PI;

export interface Load {
  handsFree?: Stance;
  feet?: Stance;
  position: Vector3;
  yaw: number;
}

export type Stance = Footing;
export { turnTo };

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

export function builderAt(load: Load, base: Station): Stance {
  if (load.handsFree) return load.handsFree;
  if (load.feet) return load.feet;
  return { x: base.x, y: 0, z: base.z, yaw: base.yaw, bend: 0 };
}

export function pickupFeet(base: Station, position: Vector3, yaw: number): Stance {
  const offset = base.size * .88;
  return {
    x: position.x - Math.sin(yaw) * offset, y: 0,
    z: position.z - Math.cos(yaw) * offset, yaw,
    bend: clamp((base.size * .79 - position.y) / (base.size * .48), 0, 1),
  };
}

function pickupDelay(start: Stance | undefined, base: Station) {
  const distance = start ? Math.hypot(start.x - base.x, start.y, start.z - base.z) : 0;
  return distance < .08 ? 0 : Math.min(425, 100 + distance * 68);
}

export function liftPiece(base: Station, ms: number, start?: Stance, ground = .48, returning?: ReturnType<typeof walkHome>): Load & { age: number } {
  const { direction, side, size, beside, garden } = base;
  // The loose piece stays on its own studs while a wandering builder comes back.
  const delay = pickupDelay(start, base);
  const age = clamp(ms - delay, 0, 1000);
  const lift = smoothstep(age, 45, 255);
  const carry = smoothstep(age, 220, 1000);
  const step = Math.sin(carry * pi);
  const x = base.x - direction * side * (beside ? .26 : garden ? -.78 : .78);
  const z = base.z - direction * (beside ? 1.38 : garden ? .66 : 1.04);
  const yaw = base.yaw - side * .52 * step;
  const height = lerp(ground, size * .79, lift);
  const load: Load & { age: number } = {
    position: new Vector3(
      lerp(base.x, x, garden ? smoothstep(carry, 0, .52) : carry) + Math.sin(yaw) * size * .88,
      height + Math.sin(lift * pi) * .062 + step * .045,
      lerp(base.z, z, garden ? smoothstep(carry, .48, 1) : carry) + Math.cos(yaw) * size * .88,
    ),
    yaw,
    age,
  };
  load.feet = pickupFeet(base, load.position, yaw);
  if (start && ms < delay) {
    const home = returning ?? walkHome(base, start);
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

export function heartTrip(base: Station, start: Stance, height: Uint8Array) {
  const small = carryScale(base.size, 2, 1, 1);
  const groundHeight = halfHeight * small;
  const home = walkHome(base, start, height);
  const picked = liftPiece(base, 260, undefined, groundHeight);
  const aim = { x: base.side * 3, y: 6, z: 4.5, width: 2, depth: 1 };
  const route = footPath(builderAt(picked, base), aim, base.side, height);
  const back = walkHome(base, route.end, height);
  return {
    home, route, back,
    at(ms: number, hover: Vector3) {
      const pickup = liftPiece(base, ms, start, groundHeight, home);
      if (pickup.age < 260) {
        pickup.position.y = Math.max(groundHeight, pickup.position.y);
        return { ...pickup, scale: small, rise: 0, unfold: 0 };
      }
      const rise = smoothstep(ms, 260 + pickupDelay(start, base), 1800);
      const unfold = smoothstep(rise, .72, 1);
      const scale = lerp(small, 1, unfold);
      const feet = { ...route.at(Math.min(1, rise * 1.18)) };
      feet.yaw = turnTo(feet.yaw, -base.side * 1.13, unfold);
      const { yaw } = feet;
      const grip = base.size * .74;
      const point = new Vector3(
        feet.x + Math.sin(yaw) * grip, feet.y + 1.37,
        feet.z + Math.cos(yaw) * grip,
      );
      // The lowest tip of the frame hangs below the brick. Clear the eaves first.
      const corner = 1 - smoothstep(Math.abs(point.x), 5.58, 6.49);
      point.z = lerp(point.z, Math.max(point.z, 5.99), corner);
      point.lerp(picked.position, 1 - smoothstep(rise, 0, .19));
      if (unfold === 1) point.copy(hover);
      else point.lerp(hover, unfold);
      point.y = Math.max(scale * halfHeight, point.y);
      return { position: point, yaw, feet, scale, rise, unfold, handsFree: undefined };
    },
  };
}

export const returnCorner = { x: 5.1, z: 4.5 };

const piece = { w: 1, h: 1, d: 1 };
const snow = ground([]);

// Keep the contact clock independent of camera placement and network delay.
function travelTime(base: Station, end: Vector3) {
  const origin = station(base.side, false, base.garden, false);
  const route = Math.hypot(origin.x - end.x, origin.z - end.z) + Math.max(0, end.y - 1) * 1.32;
  return Math.min(2180, 390 + route * 92);
}

function handPath(
  base: Station, path: ReturnType<typeof footPath>, height: Uint8Array,
  size: typeof piece, duration: number, here: Vector3, destination: Vector3,
) {
  const carried = carryScale(base.size, size.w, size.d, size.h);
  const level = Math.max(base.size * .79, size.h * carried * .5 + .12);
  const steps = Math.ceil(Math.max(12, duration / 33, path.length * 2.2));
  const hands: Vector3[] = [];
  const stances: Stance[] = [];
  const footing = (t: number) => path.at(clamp((t - .09) / .78, 0, 1));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const feet = footing(t);
    const reach = smoothstep(t, .82, 1);
    const { yaw } = feet;
    const grip = base.size * .72;
    const up = smoothstep(t, 0, .1);
    const climbing = Math.abs(feet.climb ?? 0);
    // A high step or a ladder shifts the load to the outside shoulder.
    const forward = grip * (1 - .82 * climbing);
    const side = base.size * base.side * .54 * climbing;
    const rise = level + climbing * .64 + .04 * Math.sin(Math.PI * path.length * t);
    const position = new Vector3(
      feet.x + Math.sin(yaw) * forward + Math.cos(yaw) * side, feet.y + rise,
      feet.z + Math.cos(yaw) * forward - Math.sin(yaw) * side,
    ).lerp(here, 1 - up).lerp(destination, reach);
    clearLoad(position, feet, height, .44, size.h * carried * .5);
    hands.push(position);
    stances.push(feet);
  }
  // Alternate directions so the grip starts moving before a corner and settles
  // after it. Keep projecting out of solid walls after each smoothing pass.
  const average = new Vector3();
  for (let pass = 0; pass < 7; pass++) {
    for (let i = 1; i < steps; i++) {
      const k = pass % 2 ? steps - i : i;
      const point = hands[k]!;
      const feet = stances[k]!;
      average.addVectors(hands[k - 1]!, hands[k + 1]!).multiplyScalar(.5);
      point.lerp(average, .58);
      const x = point.x - feet.x;
      const z = point.z - feet.z;
      const d = Math.hypot(x, z);
      if (d < .8) {
        const angle = Math.atan2(x + .16 * Math.sin(feet.yaw), z + .16 * Math.cos(feet.yaw));
        point.x = lerp(point.x, feet.x + .8 * Math.sin(angle), .34);
        point.z = lerp(point.z, feet.z + .8 * Math.cos(angle), .34);
      }
      point.y = Math.min(feet.y + 1.94, point.y);
      clearLoad(point, feet, height, .36, .4);
    }
  }
  hands[0] = here;
  hands[steps] = destination;

  return (t: number): Load => {
    const feet = footing(t);
    const frame = t * steps;
    const i = Math.min(steps - 1, Math.floor(frame));
    const position = new Vector3().lerpVectors(hands[i]!, hands[i + 1]!, frame - i);
    if (t > 0 && t < 1) clearLoad(position, feet, height, .12, .1);
    return { position, yaw: feet.yaw, feet: { ...feet, bend: feet.bend * (1 - smoothstep(t, 0, .1)) } };
  };
}

export function delivery(base: Station, load: Load, target: Vector3, still = false,
  height: Uint8Array = snow, size = piece, partner?: Uint8Array) {
  const destination = target.clone();
  const here = load.position.clone();
  // A second tap can come in while the boots are still on the previous ladder.
  // Keep its loose brick on the snow until the builder has walked back to it.
  const back = load.handsFree && walkHome(base, load.handsFree, height, partner);
  const from = back ? pickupFeet(base, here, load.yaw) : builderAt(load, base);
  const startYaw = load.yaw;
  const aim = workFace({ x: target.x, y: target.y - HOVER_HEIGHT, z: target.z }, size);
  const path = footPath(from, aim, base.side, height, undefined, partner);
  const duration = still || here.distanceTo(destination) < .15 ? 0 : travelTime(base, destination);
  const collect = back ? clamp(back.duration / (duration + back.duration), .14, .42) : 0;
  const carry = handPath(base, path, height, size, duration, here, destination);
  return {
    duration,
    ladders: back ? [...back.ladders, ...path.ladders] : path.ladders,
    space: path.space, end: path.end,
    at(ms: number): Load {
      const age = duration ? clamp(ms / duration, 0, 1) : 1;
      if (back && age < collect) {
        const handsFree = back.at(age * back.duration / collect);
        return { position: here.clone(), yaw: startYaw, handsFree };
      }
      const t = (age - collect) / (1 - collect);
      return carry(t);
    },
  };
}

export function walkHome(base: Station, from: Stance, height: Uint8Array = snow, partner?: Uint8Array) {
  const aim = { x: base.x, z: base.z, y: 0, width: 0, depth: 0 };
  const path = footPath(from, aim, base.side, height, base.yaw, partner);
  const duration = clamp(190 + path.length * 91, 235, 2250);
  return { duration, space: path.space, ladders: path.ladders, at: (ms: number) => path.at(ms / duration) };
}
