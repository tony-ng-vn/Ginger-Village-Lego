import { expect, it } from 'vitest';
import { nextTurn, route } from '../lib/railway';
import { choices, lineCode, readLine, puzzle, traceLine } from '../lib/drawLine';

it('keeps an exit open and accepts only connected paths from the departure to the platform', () => {
  expect(choices([15]).sort()).toEqual([10, 16, 20]);
  expect(choices([15, 16, 21])).not.toContain(20);
  expect(choices([15, 16, 17, 18, 19, 14, 9])).toEqual([]);
  for (const cells of [[15], [15, 16, 9], [15, 14, 9], [15, 16, 15, 10, 5, 6, 7, 8, 9], [10, 5, 6, 7, 8, 9]]) {
    expect(lineCode(cells)).toBeNull();
  }
  for (const text of ['', 'GB-', 'GB-////', '1'.repeat(1000), 'GB-00', 'GB-1', 'GB-1/0', 'GB-ZZZZZZZZZZ']) {
    expect(readLine(text)).toBeNull();
  }
});

it('gives every complete line a unique shareable code and a solvable puzzle', () => {
  const seen = new Set<string>();
  function draw(cells: number[]) {
    if (cells.at(-1) !== 9) {
      const options = choices(cells);
      if (!options.length) throw Error('Dead end ' + cells);
      for (const next of options) draw([...cells, next]);
      return;
    }
    const code = lineCode(cells);
    if (!code || seen.has(code)) throw Error('Code collision ' + cells);
    seen.add(code);
    const decoded = readLine(' ' + code.toLowerCase() + ' ');
    if (!decoded || decoded.join() !== cells.join()) throw Error('Wrong route ' + code);
    const stop = puzzle(decoded);
    const turns = stop.tiles.map(t => t.turn);
    if (route(stop, turns).arrived) throw Error('Already solved ' + code);
    for (let n = 0; n < 75; n++) {
      const id = nextTurn(stop, turns);
      if (id === undefined) break;
      turns[id] = turns[id]! + 1;
    }
    if (!route(stop, turns).arrived || stop.end !== 1) throw Error('No delivery ' + code);
  }
  draw([15]);
  // Independently counted by enumerating every self-avoiding walk between the platforms.
  expect(seen.size).toBe(5302);
});

it('traces a straight swipe one legal square at a time and retraces only its own tail', () => {
  const corner = [15, 16, 21];
  expect(traceLine(corner, 0, 4)).toBe(corner);
  expect(traceLine(corner, 0, 3)).toBe(corner);
  expect(traceLine(corner, 1, 3)).toEqual([15, 16]);
  expect(traceLine([15], 4, 3)).toEqual([15, 16, 17, 18, 19]);
  expect(traceLine([15, 16, 17], 0, 3)).toEqual([15]);
  expect(traceLine([15], -1, 3)).toEqual([15]);
  expect(traceLine([15], 1.5, 3)).toEqual([15]);
  expect(traceLine([15, 16, 17, 18, 19], 4, 0)).toEqual([15, 16, 17, 18, 19, 14, 9]);
});
