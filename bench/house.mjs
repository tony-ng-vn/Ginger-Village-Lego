import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const app = resolve('apps/worker');
const { buildSync } = createRequire(app + '/package.json')('esbuild');
const { outputFiles } = buildSync({
  stdin: {
    contents: `export * from './packages/domain/src/index.ts';
      export { housePlans, planStamp } from './apps/web/src/lib/housePlans.ts';`,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const source = Buffer.from(outputFiles[0].contents).toString('base64');
const game = await import('data:text/javascript;base64,' + source);
const now = '2026-12-12T09:30:00Z';
const room = game.createInitialPlotState({ creatorNickname: 'Ruby', now, plotId: 'winter', publicId: 'snow' });
const initial = game.claimBuilderSlot(room, { nickname: 'Mint', now }).value.state;
const levels = [initial];
const moves = [];
for (const t of game.CANONICAL_BLUEPRINT) {
  const move = { type: 'place_brick', brickId: 'piece_' + t.targetId, actorSlot: t.kit, now,
    targetId: t.targetId, brickKind: t.brickKind, grid: t.grid, rotation: t.requiredRotation };
  const result = game.applyPlotCommand(levels.at(-1), move);
  assert(result.ok, 'Placement failed at ' + t.targetId);
  moves.push(move);
  levels.push(result.value.state);
}
const finished = levels.at(-1);
assert.equal(finished.placedBricks.length, 230);
assert(finished.lightsOnFinaleTriggered);
export { game, initial, moves, levels, finished, now };
