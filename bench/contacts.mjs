// Run this file against the original and changed domain code with the same house.
import assert from 'node:assert/strict';
import { finished, game } from './house.mjs';

const { PLOT_GRID_SIZE: side, MAX_PLOT_HEIGHT: height, BRICK_CATALOG_BY_KIND } = game;
const cells = Array.from({ length: side * side * height }, (_, i) => ({
  x: i % side, y: Math.floor(i / (side * side)), z: Math.floor(i / side) % side,
}));
const { footprint } = BRICK_CATALOG_BY_KIND.icing_square;
assert.deepEqual(footprint, { w: 1, h: 1, d: 1 });
const check = game.firstOccupiedCell
  ? (bricks, grid) => game.firstOccupiedCell(bricks, grid, game.getRotatedFootprint(footprint, 0))
  : (bricks, grid) => {
      const map = game.computeOccupiedCellMap(bricks);
      return game.getOccupiedCells(grid, footprint, 0).find(key => map.has(key)) ?? null;
    };

for (const fresh of [false, true]) {
  const times = [];
  const expected = new Set(finished.placedBricks.flatMap(b =>
    game.getOccupiedCells(b.grid, BRICK_CATALOG_BY_KIND[b.brickKind].footprint, b.rotation)));
  for (let pass = 0; pass < 10; pass++) {
    let hits = 0;
    const start = performance.now();
    for (const cell of cells) {
      const bricks = fresh ? finished.placedBricks.slice() : finished.placedBricks;
      if (check(bricks, cell) !== null) hits++;
    }
    const ms = performance.now() - start;
    assert.equal(hits, expected.size);
    if (pass >= 3) times.push(ms);
  }
  console.log({ fresh, cells: cells.length, occupied: expected.size,
    medianUsPerCheck: times.sort((a, b) => a - b)[3] * 1000 / cells.length });
}
