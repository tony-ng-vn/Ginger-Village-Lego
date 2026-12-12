import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

// Bundle the production planner without a browser or a WebGL context.
const { buildSync } = createRequire(resolve('apps/worker/package.json'))('esbuild');
const { outputFiles } = buildSync({
  stdin: {
    resolveDir: resolve('apps/web'),
    contents: `export { Vector3 } from 'three';
      export { BRICK_CATALOG_BY_KIND, getRotatedFootprint, PLOT_GRID_SIZE } from '@gingerbread/domain';
      export { housePlans, planBook } from './src/lib/housePlans';
      export { BuilderTrack } from './src/three/builderTrack';
      export { liftPiece, station } from './src/three/builderWalk';
      export { gridToWorldCenter } from './src/three/coords';
      export { HOVER_HEIGHT } from './src/lib/brickFeedback';`,
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const {
  Vector3, BRICK_CATALOG_BY_KIND, getRotatedFootprint, PLOT_GRID_SIZE, housePlans, planBook,
  BuilderTrack, liftPiece, station, gridToWorldCenter, HOVER_HEIGHT,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

const conditions = [false, true];
const half = PLOT_GRID_SIZE / 2;
const samples = [];
const result = { pairs: 0, ladders: 0, shared: 0, collide: 0, wrongLevel: 0, wall: 0, cargo: 0, close: 0 };
const issues = [];
let floor;
const jerks = [];
function height(point) {
  const x = Math.floor(point.x) + half;
  const z = Math.floor(point.z) + half;
  return x < 0 || z < 0 || x >= PLOT_GRID_SIZE || z >= PLOT_GRID_SIZE ? 0 : floor[z * PLOT_GRID_SIZE + x];
}

function inspect(plan, page, bricks, pair, wide, rear, reverse) {
  const tracks = [new BuilderTrack(-1), new BuilderTrack(1)];
  const runs = [];
  for (const i of reverse ? [1, 0] : [0, 1]) {
    const track = tracks[i];
    const part = pair[i];
    const shape = BRICK_CATALOG_BY_KIND[part.brickKind].footprint;
    const size = getRotatedFootprint(shape, part.requiredRotation);
    const goal = new Vector3(...gridToWorldCenter(part.grid, shape, part.requiredRotation));
    goal.y += HOVER_HEIGHT;
    track.bricks = bricks;
    track.partner = tracks[1 - i];
    track.moveTo(station(track.base.side, wide, part.stage === 4, rear));
    track.carry(part.targetId, liftPiece(track.base, 1000), 5);
    track.sample(5, false);
    const start = performance.now();
    const run = runs[i] = track.send(part.targetId, goal, 10, 0, size);
    samples.push(performance.now() - start);
    result.ladders += track.ladders.length;
    if (run.at(run.duration).feet.y !== part.grid.y) result.wrongLevel++;
  }

  const shared = tracks[0].ladders.some(a => tracks[1].ladders.some(b => a.x === b.x && a.z === b.z));
  let nearest = Infinity;
  let worst = 0;
  const previous = [];
  function sample(load, i) {
    const prior = previous[i];
    if (prior) {
      const f = load.feet;
      const p = prior.feet;
      const step = Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z);
      worst = Math.max(worst, load.position.distanceTo(prior.position) - step);
    }
    previous[i] = load;
  }
  let wall = false;
  let cargo = false;
  const duration = Math.max(runs[0].duration, runs[1].duration);
  for (let t = 0; t <= duration + 16; t += 16) {
    const left = runs[0].at(t);
    const right = runs[1].at(t);
    sample(left, 0);
    sample(right, 1);
    const a = left.feet;
    const b = right.feet;
    nearest = Math.min(nearest, Math.hypot(a.x - b.x, a.z - b.z, Math.max(0, Math.abs(a.y - b.y) - .8)));
    // A planted foot can be half a stud into a single step as its heel rises.
    wall ||= height(a) > a.y + .56 || height(b) > b.y + .56;
    cargo ||= height(left.position) > left.position.y || height(right.position) > right.position.y;
  }
  jerks.push(worst);
  result.pairs++;
  if (nearest < .62) result.collide++;
  if (nearest < 1) result.close++;
  if (shared) result.shared++;
  if (wall) result.wall++;
  if (cargo) result.cargo++;
  if ((wall || cargo || shared || nearest < .62) && issues.length < 8) {
    issues.push({ plan: plan.id, page, wide, rear, reverse, wall, cargo, shared, nearest });
  }
}

for (const plan of housePlans) {
  const book = planBook(plan);
  const bricks = [];
  floor = new Uint8Array(PLOT_GRID_SIZE ** 2);
  for (let j = 0; j < book.length; j += 2) {
    const pair = book.slice(j, j + 2);
    assert(pair[0].kit === 'A' && pair[1].kit === 'B');
    for (const wide of conditions) for (const rear of conditions) for (const reverse of conditions) {
      inspect(plan, j / 2 + 1, bricks, pair, wide, rear, reverse);
    }
    for (const part of pair) {
      const { grid, brickKind, requiredRotation: rotation, targetId } = part;
      bricks.push({ grid, brickKind, targetId, rotation });
      const { w, d, h } = getRotatedFootprint(BRICK_CATALOG_BY_KIND[brickKind].footprint, rotation);
      for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
        const k = (grid.z + z) * PLOT_GRID_SIZE + grid.x + x;
        floor[k] = Math.max(floor[k], grid.y + h);
      }
    }
  }
}

samples.sort((a, b) => a - b);
jerks.sort((a, b) => a - b);
const percentile = (list, p) => +list[Math.floor(list.length * p)].toFixed(4);
console.log(JSON.stringify({ ...result, medianMs: percentile(samples, .5), p95Ms: percentile(samples, .95),
  maxMs: samples.at(-1), p95ExcessTravel: percentile(jerks, .95), maxExcessTravel: jerks.at(-1), issues }));
assert(jerks.at(-1) < 1, 'A single 16 ms step took a brick more than one stud further than its carrier');
assert.equal(result.shared + result.collide + result.wrongLevel + result.wall + result.cargo, 0);
