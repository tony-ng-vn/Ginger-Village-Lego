import {
  BRICK_CATALOG_BY_KIND, getRotatedFootprint, PLOT_GRID_SIZE,
  type GridSize, type PlacedBrick,
} from '@gingerbread/domain';

type Point = { x: number; y: number; z: number };
export interface Ladder extends Pick<Point, 'x' | 'z'> {
  bottom: number;
  top: number;
  yaw: number;
}
export interface Footing extends Point {
  yaw: number;
  bend: number;
  ladder?: Ladder;
  climb?: number;
}

// Two extra lanes of packed snow keep the outside of a full plate reachable.
const side = PLOT_GRID_SIZE + 4;
const offset = side / 2;
const cells = side * side;
const center = (v: number) => v - offset + .5;
const column = (v: number) => Math.max(0, Math.min(side - 1, Math.floor(v) + offset));
const index = (x: number, z: number) => column(z) * side + column(x);
const xOf = (k: number) => center(k % side);
const zOf = (k: number) => center(Math.floor(k / side));
const directions = [-1, 1, side, -side, side + 1, side - 1, -side - 1, 1 - side];
const half = PLOT_GRID_SIZE / 2;
const laneCost = 24;

interface WorkFace extends Point {
  width: number;
  depth: number;
}

export function workFace(center: Point, size: GridSize): WorkFace {
  return { x: center.x, z: center.z, y: Math.max(0, Math.round(center.y - size.h / 2)),
    width: size.w, depth: size.d };
}

function plusHeight(difference: number) {
  return difference <= 1 ? difference * 1.4 : 3.5 + difference * 1.9;
}

function stepCost(from: number, to: number, height: Uint8Array) {
  if (to < 0 || to >= cells || Math.abs(from % side - to % side) > 1) return Infinity;
  const a = height[from]!;
  const b = height[to]!;
  const gap = Math.abs(to - from);
  if (gap === 1 || gap === side) return 1 + plusHeight(Math.abs(b - a));
  // Never cut a diagonal across an occupied corner or climb on a diagonal.
  const stride = to % side - from % side;
  if (a !== b || height[from + stride]! > a || height[to - stride]! > a) return Infinity;
  return Math.SQRT2;
}

function workingCost(x: number, y: number, z: number, aim: WorkFace, hand: number) {
  const dx = Math.abs(x - aim.x);
  const dz = Math.abs(z - aim.z);
  const edgeX = dx - aim.width / 2;
  const edgeZ = dz - aim.depth / 2;
  // Leave the footprint open and prefer the long side of a beam.
  if (Math.max(edgeX, edgeZ) < .4 || Math.max(edgeX, edgeZ) > 1.04) return Infinity;
  const corner = Math.min(edgeX, edgeZ) > 0;
  const outward = (Math.abs(aim.x) === Math.abs(aim.z) ? 0 :
    Math.abs(aim.x) > Math.abs(aim.z) ? Math.abs(x) - Math.abs(aim.x) : Math.abs(z) - Math.abs(aim.z));
  const reach = Math.hypot(dx, dz);
  return plusHeight(Math.max(0, aim.y - y)) + Math.max(0, y - aim.y) * 40 +
    Math.max(0, reach - 1.15) * 9 + (corner ? 2 : 0) + (x - aim.x) * hand * -.45 -
    (aim.y > 0 ? Math.max(-1, Math.min(1, outward)) * 3 : 0);
}

// Find the cheapest usable working face, including the climb needed at the end.
// The whole search fits on the plate and runs once per trip, never per frame.
function search(start: number, aim: WorkFace, hand: number, height: Uint8Array,
  home: boolean, partner?: Uint8Array) {
  const bench = index(aim.x, aim.z);
  const cost = new Float64Array(cells).fill(Infinity);
  const previous = new Int16Array(cells).fill(-1);
  const open = [start];
  cost[start] = 0;
  let best = Infinity;
  let end = start;
  while (open.length) {
    let pick = 0;
    for (let i = 1; i < open.length; i++) if (cost[open[i]!]! < cost[open[pick]!]!) pick = i;
    const k = open[pick]!;
    open[pick] = open[open.length - 1]!;
    open.pop();
    const elapsed = cost[k]!;
    if (elapsed > best + 3) break;
    const x = xOf(k);
    const z = zOf(k);
    const floor = height[k]!;
    let extra: number;
    if (home) {
      // Builders can put a decoration on yesterday's pickup spot.
      const distance = Math.hypot(x - aim.x, z - aim.z);
      extra = height[bench] ? distance * 8 + floor * 10 : k === bench ? 0 : Infinity;
    } else {
      extra = workingCost(x, floor, z, aim, hand) + (partner?.[k] ?? 0);
    }
    if (elapsed + extra < best) {
      best = elapsed + extra;
      end = k;
      if (home && k === bench && !floor) break;
    }
    for (const delta of directions) {
      const neighbor = k + delta;
      const step = stepCost(k, neighbor, height);
      if (!Number.isFinite(step)) continue;
      let squeeze = partner?.[neighbor] ?? 0;
      if (partner && height[neighbor]! - floor > 1) squeeze += partner[k]!;
      if (partner && step === Math.SQRT2) {
        const across = neighbor % side - k % side;
        // Diagonals can cross at their midpoint without sharing either stud.
        if (partner[k + across]! >= laneCost && partner[neighbor - across]! >= laneCost) squeeze += laneCost;
      }
      const next = elapsed + step + squeeze;
      if (next < cost[neighbor]!) {
        if (cost[neighbor] === Infinity) open.push(neighbor);
        cost[neighbor] = next;
        previous[neighbor] = k;
      }
    }
  }
  const path = [];
  for (let at = end; at !== -1; at = previous[at]!) {
    path.push({ x: xOf(at), z: zOf(at), y: height[at]! });
  }
  return path.reverse();
}

export function ground(bricks: readonly PlacedBrick[], skip?: string) {
  const height = new Uint8Array(cells);
  for (const b of bricks) {
    if (skip && b.targetId === skip) continue;
    const { w, d, h } = getRotatedFootprint(BRICK_CATALOG_BY_KIND[b.brickKind].footprint, b.rotation);
    const start = index(b.grid.x - half, b.grid.z - half);
    for (let j = 0; j < d; j++) {
      for (let i = 0; i < w; i++) {
        const k = start + j * side + i;
        height[k] = Math.max(height[k]!, b.grid.y + h);
      }
    }
  }
  return height;
}

interface Span {
  from: Point;
  to: Point;
  yaw: number;
  start: number;
  length: number;
  ladder?: Ladder;
}

export function turnTo(start: number, end: number, t: number) {
  const gap = end - start;
  return start + Math.atan2(Math.sin(gap), Math.cos(gap)) * t;
}

const blend = (a: number, b: number, t: number) => a + (b - a) * t;
function ease(t: number) {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}

// The second builder can still use a narrow passage if there is no other way.
// A separate lane is usually cheaper than squeezing past the first builder.
function leaveRoom(path: Point[]) {
  const space = new Uint8Array(cells);
  for (const point of path) {
    const k = index(point.x, point.z);
    const last = point === path.at(-1);
    space[k] = last ? 36 : laneCost;
    for (const delta of directions) {
      const next = k + delta;
      if (next < 0 || next >= cells || Math.abs(k % side - next % side) > 1) continue;
      const beside = Math.abs(delta) === 1 || Math.abs(delta) === side;
      space[next] = Math.max(space[next]!, last ? 10 : beside ? 4 : 1);
    }
  }
  return space;
}

export function footPath(from: Footing, aim: WorkFace, hand: number, height: Uint8Array,
  homeYaw?: number, partner?: Uint8Array) {
  const returning = homeYaw !== undefined;
  const start = index(from.x, from.z);
  const nodes = search(start, aim, hand, height, returning, partner);
  const space = leaveRoom(nodes);
  const spans: Span[] = [];
  const ladders: Ladder[] = [];
  let length = 0;
  let here: Point = from;

  function add(to: Point, ladder?: Ladder) {
    const dx = to.x - here.x;
    const dz = to.z - here.z;
    const size = Math.hypot(dx, (to.y - here.y) * (ladder ? 1.45 : 1), dz);
    if (size < .001) return;
    const yaw = ladder?.yaw ?? Math.atan2(dx, dz);
    if (ladder && !ladders.includes(ladder)) ladders.push(ladder);
    spans.push({ from: here, to, yaw, start: length, length: size, ladder });
    length += size;
    here = to;
  }

  function climb(y: number, yaw: number, support?: Ladder) {
    const { x, z } = here;
    const ladder = support ?? { x, z, bottom: Math.min(here.y, y), top: Math.max(here.y, y), yaw };
    add({ x, y, z }, ladder);
  }

  if (from.y > height[start]! + .001) climb(height[start]!, from.yaw, from.ladder);
  // Starting between studs should never turn a walker back to the center of
  // the cell they are already leaving.
  if (nodes[1] && nodes[1].y === here.y) nodes.shift();
  for (const next of nodes) {
    const rise = next.y - here.y;
    const dx = next.x - here.x;
    const dz = next.z - here.z;
    if (rise > 1) {
      climb(next.y, Math.atan2(dx, dz));
    } else if (rise < -1) {
      add({ ...next, y: here.y });
      climb(next.y, Math.atan2(-dx, -dz));
    }
    add(next);
  }
  const finalYaw = homeYaw ?? Math.atan2(aim.x - here.x, aim.z - here.z);
  if (returning && !height[index(aim.x, aim.z)]) add({ x: aim.x, y: aim.y, z: aim.z });
  if (!returning && here.y < aim.y) climb(aim.y, finalYaw);
  const top = spans.at(-1)?.ladder;
  const end = { ...here, yaw: finalYaw, bend: 0, ladder: top };

  function at(t: number): Footing {
    if (t <= 0) return from;
    if (t >= 1 || !length) return end;
    // Keep an even walking pace between the short turns at departure and arrival.
    const position = (t - .92 * Math.sin(t * Math.PI * 2) / (Math.PI * 2)) * length;
    let i = 0;
    while (i + 1 < spans.length && spans[i + 1]!.start <= position) i++;
    const step = spans[i]!;
    const { from: a, to: b, yaw, ladder } = step;
    const local = position - step.start;
    const u = Math.max(0, Math.min(1, local / step.length));
    const up = b.y - a.y;
    const climb = ladder ? Math.sign(up) * Math.min(1, local * 3, (step.length - local) * 3) : undefined;
    const feet = ladder || !up ? u : ease((u - .2) / .6);
    const facing = turnTo(spans[i - 1]?.yaw ?? from.yaw, yaw, ease(local / Math.min(.58, step.length)));
    return {
      x: blend(a.x, b.x, u), z: blend(a.z, b.z, u), y: blend(a.y, b.y, feet),
      yaw: turnTo(facing, finalYaw, ease(1 - (length - position) / .8)),
      bend: from.bend * (1 - ease(position / .52)),
      ladder, climb,
    };
  }
  return { length, ladders, at, end, space };
}

// Move the grip around a high corner, or raise it above a low sill.
export function clearLoad(point: Point, feet: Footing, height: Uint8Array, radius: number, drop: number) {
  const x = Math.floor(point.x);
  const z = Math.floor(point.z);
  for (let a = x - 1; a <= x + 1; a++) {
    for (let b = z - 1; b <= z + 1; b++) {
      const top = height[index(a, b)]!;
      if (!top || top + drop <= point.y) continue;
      const x0 = a - radius;
      const x1 = a + 1 + radius;
      const z0 = b - radius;
      const z1 = b + 1 + radius;
      if (point.x <= x0 || point.x >= x1 || point.z <= z0 || point.z >= z1) continue;
      const dx = feet.x <= a ? x0 - point.x : feet.x >= a + 1 ? x1 - point.x : Infinity;
      const dz = feet.z <= b ? z0 - point.z : feet.z >= b + 1 ? z1 - point.z : Infinity;
      if (top + drop - point.y < Math.min(Math.abs(dx), Math.abs(dz)) * 1.15) point.y = top + drop;
      else if (Math.abs(dx) < Math.abs(dz)) point.x += dx;
      else point.z += dz;
    }
  }
}
