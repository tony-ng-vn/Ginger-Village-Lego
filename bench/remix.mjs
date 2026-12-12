import assert from 'node:assert/strict';
import { finished, game, now, levels } from './house.mjs';

const { PLOT_GRID_SIZE: side, MAX_PLOT_HEIGHT: height, getOccupiedCells, BRICK_CATALOG_BY_KIND } = game;
const base = { actorSlot: 'A', now, brickId: 'trial', brickKind: 'icing_square', rotation: 0 };
const trial = { ...base, grid: { x: 0, y: height - 1, z: 0 } };
function time(fresh) {
  const times = [];
  for (let pass = 0; pass < 8; pass++) {
    const start = performance.now();
    for (let i = 0; i < 2000; i++) {
      const state = fresh ? { ...finished, placedBricks: finished.placedBricks.slice() } : finished;
      assert(game.placeBrick(state, trial).ok);
    }
    if (pass) times.push((performance.now() - start) / 2);
  }
  return times.sort((a, b) => a - b)[3];
}

console.log({ node: process.version, repeatUs: time(false), freshUs: time(true) });
let bytes = 0, compactBytes = 0, packed = 0;
for (const [i, level] of levels.entries()) {
  if (!i) continue;
  const after = levels[i - 1].latestSeq;
  const state = { ...level, revision: i, updatedAt: '2026-12-12T09:31:00.000Z' };
  for (const slot of ['A', 'B']) {
    const ordinary = game.roomChanges(state, slot, after);
    const compact = game.roomChanges(state, slot, after, i - 1, true);
    const measure = changes => Buffer.byteLength(JSON.stringify({ type: 'changes', changes }));
    bytes += measure(ordinary);
    compactBytes += measure(compact);
    if ('rows' in compact) packed++;
    const prior = game.projectPlotForBuilder({ ...levels[i - 1], revision: i - 1 }, slot);
    assert.deepEqual(game.readRoomUpdate(prior, compact), game.readRoomUpdate(prior, ordinary));
  }
}
console.log({ bytes, compactBytes, packed });

// Compare against the independent cell enumeration, including a hole after removal.
let checks = 0;
for (const bricks of [finished.placedBricks, finished.placedBricks.filter((_, i) => i % 3)]) {
  const occupied = new Set(bricks.flatMap(b =>
    getOccupiedCells(b.grid, BRICK_CATALOG_BY_KIND[b.brickKind].footprint, b.rotation)));
  const state = { ...finished, placedBricks: bricks };
  for (const brickKind of ['icing_square', 'roof_beam', 'gift_pile']) {
    const { footprint } = BRICK_CATALOG_BY_KIND[brickKind];
    for (const rotation of game.VALID_ROTATIONS) {
      for (let i = 0; i < side * side * height; i++) {
        const grid = { x: i % side, y: Math.floor(i / (side * side)), z: Math.floor(i / side) % side };
        const result = game.placeBrick(state, { ...base, brickKind, grid, rotation });
        const cell = getOccupiedCells(grid, footprint, rotation).find(key => occupied.has(key));
        const expected = !game.isWithinPlotBounds(grid, footprint, rotation) ? 'INVALID_GRID_BOUNDS'
          : cell ? 'CELL_OCCUPIED' : 'ok';
        assert.equal(result.ok ? 'ok' : result.error.code, expected);
        if (expected === 'CELL_OCCUPIED') assert(result.error.message.includes('(' + cell + ')'));
        checks++;
      }
    }
  }
}
console.log({ checks });
