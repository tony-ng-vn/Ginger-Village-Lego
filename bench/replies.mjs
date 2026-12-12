import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { game, levels, now } from './house.mjs';

// Both formats use the same state, history, simulated actor and acknowledged prefix.
// The full response remains available for clients that did not request changes.
const samples = levels.slice(1).map((room, i) => {
  const prior = game.acknowledgeReplay(levels[i], 'A', levels[i].latestSeq, now);
  // Room creation and joining each consumed a revision before the first move.
  const base = game.projectPlotForBuilder({ ...prior, revision: i + 2 }, 'A');
  const events = room.events.slice(prior.events.length);
  const state = game.acknowledgeReplay({ ...room, revision: i + 3 }, 'A', events[0].actorSlot === 'A' ? room.latestSeq : prior.latestSeq, now);
  const full = () => JSON.stringify({ plot: game.projectPlotForBuilder(state, 'A'), emittedEvents: events });
  const compact = () => JSON.stringify({ changes: game.roomChanges(state, 'A', prior.latestSeq, base.revision), emitted: events.length });
  const unpack = msg => game.readRoomUpdate(base, JSON.parse(msg).changes).plot;
  const fullText = full();
  const smallText = compact();
  assert.deepStrictEqual(unpack(smallText), JSON.parse(fullText).plot);
  const wire = text => text.length < 1024 ? text.length : gzipSync(text, { level: 6 }).length;
  return {
    full: { write: full, read: () => JSON.parse(fullText).plot, bytes: wire(fullText), raw: fullText.length },
    compact: { write: compact, read: () => unpack(smallText), bytes: wire(smallText), raw: smallText.length },
  };
});

let sink = 0;
function measure(from, to) {
  const subset = samples.slice(from, to);
  const full = subset.map(s => s.full);
  const compact = subset.map(s => s.compact);
  const sequence = [full, compact, compact, full];
  const n = Math.ceil(1000 / subset.length) * subset.length;
  const clocks = { full: [], compact: [] };
  for (let pair = 0; pair < 6; pair++) {
    for (const cases of sequence) {
      const start = process.threadCpuUsage();
      for (let i = 0; i < n; i++) sink += cases[i % subset.length].write().length;
      const writing = process.threadCpuUsage(start);
      const parse = process.threadCpuUsage();
      for (let i = 0; i < n; i++) sink += cases[i % subset.length].read().placedBricks.length;
      const reading = process.threadCpuUsage(parse);
      if (pair) clocks[cases === full ? 'full' : 'compact'].push([
        (writing.user + writing.system) / n, (reading.user + reading.system) / n,
      ]);
    }
  }
  const median = values => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
  function result(cases, times) {
    return {
      bodyBytes: cases.reduce((v, x) => v + x.bytes, 0),
      rawBytes: cases.reduce((v, x) => v + x.raw, 0),
      writeUs: median(times.map(t => t[0])), readUs: median(times.map(t => t[1])),
      totalUs: median(times.map(([w, r]) => w + r)), times,
    };
  }
  return { from, to, n, full: result(full, clocks.full), compact: result(compact, clocks.compact) };
}
const book = measure(0, samples.length);
const first = measure(0, 8);
const last = measure(samples.length - 10, samples.length);
const result = { commit: execFileSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8'}).trim(),
  node: process.version, book, first, last, sink };
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(result) + '\n');
console.log('section | full then compact | encoded bytes, raw bytes, write us, read us, combined us');
for (const [name, x] of Object.entries({ book, first, last })) {
  const show = r => [r.bodyBytes, r.rawBytes, r.writeUs.toFixed(2), r.readUs.toFixed(2), r.totalUs.toFixed(2)].join(' ');
  console.log(name, show(x.full), show(x.compact));
}
