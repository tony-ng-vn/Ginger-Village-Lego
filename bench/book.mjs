import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpus } from 'node:os';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { game, initial, moves, levels } from './house.mjs';

const output = process.argv[2];
assert(output, 'Run node bench/book.mjs bench-results/book.json');
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const runs = {};
let checksum = 0;
function measure(name, n, fn, prepare = () => {}) {
  const samples = [];
  for (let pass = 0; pass < 9; pass++) {
    const batch = prepare();
    const start = process.threadCpuUsage();
    for (let i = 0; i < n; i++) checksum += fn(i, batch);
    const { user, system } = process.threadCpuUsage(start);
    if (pass >= 2) samples.push((user + system) / n);
  }
  const medianUs = samples.toSorted((a, b) => a - b)[3];
  runs[name] = { n, medianUs, samples };
  console.log(name, medianUs.toFixed(3), 'us');
}

const end = game.CANONICAL_BLUEPRINT.length;
const late = levels.slice(-33, -1).map(({ placedBricks, stage }) => {
  const bricks = placedBricks.slice();
  for (let i = 0; i < bricks.length - 1; i += 4) [bricks[i], bricks[i + 1]] = [bricks[i + 1], bricks[i]];
  return { bricks, stage };
});
const fresh = () => Array.from({ length: 3000 }, (_, i) => {
  const { bricks, stage } = late[i % late.length];
  return { bricks: bricks.slice(), stage };
});
function page({ bricks, stage }) {
  const step = game.getBuildStep(bricks, stage);
  return 4 * step.number + Number(Boolean(step.A)) + 2 * Number(Boolean(step.B));
}
measure('next page', 3000, (i, batch) => page(batch[i]), fresh);
measure('progress', 3000, (i, batch) => {
  const { bricks, stage } = batch[i];
  const { kitA, kitB } = game.getStageProgress(bricks, stage, 'guided');
  return kitA.remaining + 2 * kitB.remaining;
}, fresh);
const restored = JSON.parse(JSON.stringify(late));
measure('restored page', 16000, i => page(restored[i % restored.length]));
const missing = late.map(({ stage, bricks }) => ({
  stage, bricks: bricks.filter((b, i) => i !== bricks.length - 7),
}));
measure('after removal', 16000, i => page(missing[i % missing.length]));
measure('command and projection', 3000, i => {
  const index = i % moves.length;
  const next = game.applyPlotCommand(levels[index], moves[index]).value.state;
  return game.projectPlotForBuilder(next, 'A').latestSeq;
});
measure('complete book', 50, i => {
  let state = initial;
  for (let j = 0; j < moves.length; j++) {
    const index = i % 2 ? j ^ 1 : j;
    state = game.applyPlotCommand(state, moves[index]).value.state;
  }
  assert.equal(state.mode, 'free_remix');
  assert.equal(state.placedBricks.length, end);
  return state.latestSeq;
});
// Pair order can flip, and a player may go back and take an early brick off.
const digest = createHash('sha256');
let cases = 0;
for (const blueprint of [game.CANONICAL_BLUEPRINT, game.CLASSIC_BLUEPRINT]) {
  const bricks = blueprint.map(({ targetId, kit }, i) => ({ targetId, placedBy: kit, placedAtSeq: i + 1 }));
  const flipped = bricks.slice();
  if (blueprint === game.CANONICAL_BLUEPRINT) {
    for (let i = 0; i < flipped.length; i += 4) [flipped[i], flipped[i + 1]] = [flipped[i + 1], flipped[i]];
  }
  function visit(arr) {
    for (let stage = 1; stage <= 4; stage++) {
      const page = game.getBuildStep(arr, stage);
      const progress = game.getStageProgress(arr, stage, 'guided');
      digest.update(JSON.stringify([page, progress]));
      cases++;
    }
  }
  for (let count = 0; count <= bricks.length; count++) {
    const subset = flipped.slice(0, count);
    visit(bricks.slice(0, count));
    visit(subset);
    visit(subset.toReversed());
    visit([...subset, { ...bricks[0], targetId: null }]);
    visit([...subset, bricks[0]]);
    for (let j = 0; j < subset.length; j++) {
      visit(subset.toSpliced(j, 1));
    }
  }
}
const hash = digest.digest('hex');
console.log(cases, 'checks', hash);
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify({ commit, cpu: cpus()[0]?.model, node: process.version, runs, checksum, cases, hash }) + '\n');
