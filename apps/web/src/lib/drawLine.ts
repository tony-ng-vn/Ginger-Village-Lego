import { directions, station } from './railway';

// Cell numbers read left to right. The platforms meet rows four and two.
export const departure = 15, destination = 9;
const offsets = directions.map(d => d.z * 5 + d.x);

function neighbors(cell: number) {
  const row = Math.floor(cell / 5);
  return offsets.map(d => cell + d).filter(n => n >= 0 && n < 25 &&
    (n % 5 === cell % 5 || Math.floor(n / 5) === row));
}

export function choices(path: readonly number[]) {
  const head = path[path.length - 1]!;
  if (head === destination) return [];
  // Flood from the far platform without crossing laid track. A turn is offered
  // only if its square is still connected to the platform.
  const open = new Set([destination]);
  for (const cell of open) {
    for (const n of neighbors(cell)) if (!path.includes(n)) open.add(n);
  }
  return neighbors(head).filter(n => open.has(n));
}

// A fast stroke can skip several cells. Follow one straight segment at a time,
// checking each join and undoing only along the last piece of laid track.
export function traceLine(path: number[], col: number, row: number) {
  const head = path.at(-1)!;
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || col >= 5 || row >= 5) return path;
  if (head % 5 !== col && Math.floor(head / 5) !== row) return path;
  const target = row * 5 + col;
  const step = Math.sign(target - head) * (head % 5 === col ? 5 : 1);
  let line = path;
  for (let cell = head; cell !== target; cell += step) {
    const next = cell + step;
    if (next === line.at(-2)) line = line.slice(0, -1);
    else if (choices(line).includes(next)) line = [...line, next];
    else break;
  }
  return line;
}

// Two bits per move plus a leading sentinel fit in 49 bits for the whole grid.
// A code carries no identity, address, saved game or shared house information.
export function lineCode(path: readonly number[]) {
  if (path.length > 25 || path[0] !== departure || path.at(-1) !== destination) return null;
  if (new Set(path).size !== path.length) return null;
  let value = 1;
  for (let i = 1; i < path.length; i++) {
    const prev = path[i - 1]!, cell = path[i]!;
    if (!neighbors(prev).includes(cell)) return null;
    value = value * 4 + offsets.indexOf(cell - prev);
  }
  return 'GB-' + value.toString(36).toUpperCase();
}

export function readLine(input: string) {
  const code = input.trim().toUpperCase();
  if (!/^GB-[A-Z0-9]{1,10}$/.test(code)) return null;
  const digits = parseInt(code.slice(3), 36).toString(4);
  const path = [departure];
  for (const d of digits.slice(1)) path.push(path.at(-1)! + offsets[Number(d)]!);
  return lineCode(path) === code ? path : null;
}

export function puzzle(path: readonly number[]) {
  const code = lineCode(path);
  if (!code) throw Error('Incomplete railway');
  const steps = path.slice(1).map((v, i) => 'NESW'[offsets.indexOf(v - path[i]!)]).join('');
  const stop = station(steps, '');
  let seed = parseInt(code.slice(3), 36);
  for (const tile of stop.tiles) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const sides = tile.bend ? 4 : 2;
    // Block the entrance even if another route happens to join up elsewhere.
    const spin = tile.id === 0 ? sides / 2 : (seed >>> 16) % sides;
    tile.turn = (tile.answer + spin) % sides;
  }
  return stop;
}
