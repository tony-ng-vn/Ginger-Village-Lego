import assert from 'node:assert/strict';
import { game, initial, moves } from './house.mjs';

const houses = Number(process.argv[2] ?? 1000);
assert(Number.isSafeInteger(houses) && houses > 0);
let seed = 317;
const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8;
const heapMiB = [];
let packed = 0, details = 0, snapshots = 0;
const start = performance.now();
for (let i = 0; i < houses; i++) {
  let state = { ...initial, plotId: 'house-' + i, revision: 2 };
  const slot = i % 2 ? 'A' : 'B';
  let view = game.projectPlotForBuilder(state, slot);
  // Each player can arrive first. The other device sometimes misses a whole chapter.
  let reconnect = 1 + next() % 40;
  for (let j = 0; j < moves.length; j += 2) {
    const first = j + next() % 2;
    for (const index of [first, 2 * j + 1 - first]) {
      const move = moves[index];
      const result = game.applyPlotCommand(state, move);
      assert(result.ok, 'Rejected step ' + index + ' in house ' + i);
      const saved = result.value.state;
      state = { ...game.acknowledgeReplay(saved, move.actorSlot, saved.latestSeq, move.now),
        revision: state.revision + 1 };
      if (--reconnect && !state.lightsOnFinaleTriggered) continue;
      const packet = game.roomChanges(state, slot, view.latestSeq, view.revision, true);
      if (packet) {
        const wire = JSON.parse(JSON.stringify(packet));
        view = game.readRoomUpdate(view, wire).plot;
        assert.equal(game.readRoomUpdate(view, wire), null);
        if ('rows' in packet) packed++;
        else details++;
      } else {
        snapshots++;
        view = game.projectPlotForBuilder(state, slot);
      }
      reconnect = 1 + next() % 40;
    }
  }
  assert(view.lightsOnFinaleTriggered);
  assert.deepEqual(view, game.projectPlotForBuilder(state, slot));
  if (global.gc && (i + 1) % 1000 === 0) {
    global.gc();
    heapMiB.push(Number((process.memoryUsage().heapUsed / 2 ** 20).toFixed(2)));
  }
}
console.log({ node: process.version, houses, placements: houses * moves.length, packed, details, snapshots,
  seconds: (performance.now() - start) / 1000, heapMiB });
