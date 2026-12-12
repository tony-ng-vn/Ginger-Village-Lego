import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { levels, moves } from './house.mjs';
import { serve } from './server.mjs';

const collide = process.argv.includes('--collide');
const table = await serve({ root: process.cwd(), rtt: 0, socket: false, meter: true });
let path = table.url + '/api/plots';

async function post(route, body) {
  const response = await fetch(path + route, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(collide && route === '/commands' && { 'x-bench-race': '1' }),
    },
    body: JSON.stringify(body),
  });
  assert.ok(response.ok, route + ' returned ' + response.status);
  return response.json();
}

try {
  const { pairKey } = await post('', { nickname: 'Ruby' });
  path += '/' + pairKey;
  await post('/claim', { nickname: 'Mint', slot: 'B' });
  const ids = new Set();
  let after = 0;
  let version;
  for (let i = 0; i < moves.length; i += 2) {
    table.phase('page' + (1 + i / 2));
    await Promise.all(moves.slice(i, i + 2).map(move => {
      // Give both runs the same identifiers without making them easier to compress.
      const brickId = 'brk_' + createHash('sha256').update(move.targetId).digest('hex').slice(0, 10);
      ids.add(brickId);
      return post('/commands', { slot: move.actorSlot, after, seenSeq: after, command: { ...move, brickId } });
    }));
    const view = await post('/sync', { slot: 'A', after, version });
    const state = view.messages.find(message => message.plot)?.plot;
    assert.equal(state?.latestSeq, levels[i + 2].latestSeq);
    assert.equal(state.placedBricks.length, i + 2);
    assert.deepEqual(new Set(state.placedBricks.map(piece => piece.brickId)), ids);
    assert.equal(state.lightsOnFinaleTriggered, i + 2 === moves.length);
    after = state.latestSeq;
    version = view.version;
  }
  const totals = {};
  for (const { storage } of table.rows) {
    for (const [key, amount] of Object.entries(storage)) totals[key] = (totals[key] ?? 0) + amount;
  }
  assert.equal(totals.writes, 2 + moves.length);
  const conflicts = totals.attempts - totals.writes;
  const work = table.rows.filter(row => row.group === 'commands').map(row => row.work).sort((a, b) => a - b);
  console.log({ ...totals, conflicts, p50: work[Math.floor(work.length / 2)], p95: work[Math.floor(work.length * .95)] });
  if (collide) assert.ok(conflicts >= moves.length / 4, 'Expected overlapping writes on at least half the pages');
  if (!conflicts) console.warn('The worker serialized every page on this run. No retries were exercised.');
  if (process.argv[2] && process.argv[2] !== '--collide') writeFileSync(process.argv[2], JSON.stringify(table.rows) + '\n');
} finally {
  await table.close();
}
