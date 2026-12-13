// Directions run clockwise from north. One tile spans one unit in the scene.
export const directions = [
  { name: 'north', key: 'ArrowUp', x: 0, z: -1 },
  { name: 'east', key: 'ArrowRight', x: 1, z: 0 },
  { name: 'south', key: 'ArrowDown', x: 0, z: 1 },
  { name: 'west', key: 'ArrowLeft', x: -1, z: 0 },
] as const;
export const arrow = (key: string) => directions.find(d => d.key === key);
const opposite = (side: number) => (side + 2) % 4;

export interface RailTile {
  id: number;
  x: number;
  z: number;
  bend: boolean;
  answer: number;
  turn: number;
}

export function station(path: string, scramble: string) {
  let x = 0, z = 3, from = 3;
  const tiles: RailTile[] = [];
  const cells = new Map<number, number>();
  for (const step of path + 'E') {
    const id = tiles.length;
    const to = 'NESW'.indexOf(step);
    const bend = opposite(from) !== to;
    const answer = bend ? ((from + 1) % 4 === to ? from : to) : from % 2;
    const turn = (answer + Number(scramble[id] ?? 0)) % (bend ? 4 : 2);
    tiles.push({ id, x, z, bend, turn, answer });
    cells.set(z * 5 + x, id);
    x += directions[to]!.x;
    z += directions[to]!.z;
    from = opposite(to);
  }
  return { tiles, cells, start: 3, end: z };
}

// The first stretch teaches one turn. Later lines curve back past the same hills.
export const stations = [
  station('EENNEE', '0100000'),
  station('ENENEE', '0301010'),
  station('ENNNEESE', '031001210'),
  station('EESENNWNEE', '10120300110'),
  station('EEENWWNNEESE', '0102110120131'),
  station('ENNNESSSSENNNE', '120110101301101'),
  station('ESEEENNWSWNWNEEE', '13010123231030111'),
  station('ESENESENNWWWWNEENESE', '113202321101021103231'),
];
export type Station = typeof stations[number];

export function connections(tile: RailTile, turn: number) {
  return [turn % 4, (turn + (tile.bend ? 1 : 2)) % 4] as const;
}

// Follow real joins from the engine. A different valid line also earns a delivery.
export function route(stop: Station, turns: number[]) {
  let x = 0, z = stop.start, from = 3;
  const visited: number[] = [];
  while (x >= 0 && x < 5 && z >= 0 && z < 5) {
    const id = stop.cells.get(z * 5 + x);
    if (id === undefined || visited.includes(id)) break;
    const [a, b] = connections(stop.tiles[id]!, turns[id]!);
    if (from !== a && from !== b) break;
    visited.push(id);
    const to = from === a ? b : a;
    x += directions[to]!.x;
    z += directions[to]!.z;
    from = opposite(to);
  }
  return { visited, arrived: x === 5 && z === stop.end };
}

export function nextTurn(stop: Station, turns: number[]) {
  if (route(stop, turns).arrived) return undefined;
  return stop.tiles.find(t => turns[t.id]! % (t.bend ? 4 : 2) !== t.answer)?.id;
}

// Constant distance along straight lines and quarter circles keeps the wheels
// on the rails through a corner. Each carriage samples the same path behind it.
export function journey(stop: Station, visited: number[]) {
  const points = [{ x: -1, z: stop.start }, ...visited.map(i => stop.tiles[i]!), { x: 5, z: stop.end }];
  let length = 0;
  const legs = points.map(({ x, z }, i) => {
    const prev = points[i - 1] ?? { x: x - 1, z };
    const next = points[i + 1] ?? { x: x + 1, z };
    const ax = x - prev.x, az = z - prev.z, bx = next.x - x, bz = next.z - z;
    const straight = ax === bx && az === bz;
    const start = length;
    const lead = i === 0 ? 0 : .5;
    length += straight ? lead + (i === points.length - 1 ? 0 : .5) : Math.PI / 4;
    return { x: x - ax * lead, z: z - az * lead, ax, az, bx, bz, start, end: length, straight };
  });
  return { legs, length };
}

export function railPose(path: ReturnType<typeof journey>, distance: number) {
  const at = Math.max(0, Math.min(distance, path.length));
  const { x, z, ax, az, bx, bz, start, straight } = path.legs.find(l => at <= l.end)!;
  const d = at - start;
  if (straight) return { x: x + ax * d, z: z + az * d, yaw: -Math.atan2(az, ax) };
  const s = Math.sin(2 * d), c = Math.cos(2 * d);
  return { x: x + .5 * (ax * s + bx * (1 - c)), z: z + .5 * (az * s + bz * (1 - c)),
    yaw: -Math.atan2(az * c + bz * s, ax * c + bx * s) };
}
