import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const sum = values => values.reduce((a, b) => a + b, 0);
const round = x => Math.round(x * 10) / 10;
function stats(values) {
  if (!values.length) return;
  const sorted = values.toSorted((x, y) => x - y);
  const at = fraction => round(sorted[Math.ceil(values.length * fraction) - 1]);
  return { n: sorted.length, p50: at(.5), p95: at(.95), p99: at(.99), max: at(1),
    over20: values.filter(x => x > 20).length };
}

function traffic(rows) {
  const output = {};
  for (const row of rows) {
    const record = output[row.group] ??= { count: 0, up: 0, down: 0, body: 0, raw: 0 };
    record.count++;
    for (const k of ['up','down','body','raw']) record[k] += row[k] ?? 0;
  }
  return Object.fromEntries(Object.entries(output).sort(([,a],[,b]) => b.up + b.down - a.up - a.down));
}

const events = (page, name) => page.events.filter(([key]) => key === name).map(([, t]) => page.start + t);
function matchingEvents(page, from, to, peer = page) {
  const ends = events(peer, to);
  const starts = events(page, from);
  return starts.flatMap((time, i) => {
    const end = ends.find(t => t >= time && (!starts[i + 1] || t < starts[i + 1]));
    return end === undefined ? [] : [{ index: i, time, end }];
  });
}

function durations(page, from, to) {
  return matchingEvents(page, from, to).map(({ time, end }) => end - time);
}

function handSignals(page, peer, pick, put) {
  const clicks = events(page, put);
  const releases = events(peer, 'end:hand');
  const frames = peer.frames.map(([t]) => peer.start + t);
  let frame = 0;
  return matchingEvents(page, pick, 'hand', peer).map(({ index, time, end }) => {
    while (frames[frame] < end) frame++;
    const release = releases.find(t => t > end);
    return { delay: end - time, beforeClick: end <= clicks[index], withFrame: frames[frame] < release };
  });
}

function dragTiming(sender, receiver) {
  const elapsed = (start, from, finish, to) =>
    stats(matchingEvents(start, from, to, finish).map(({ time, end }) => end - time));
  return {
    toSend: elapsed(sender, 'move', sender, 'sent'),
    delivery: elapsed(sender, 'sent', receiver, 'received'),
    toLabel: elapsed(receiver, 'received', receiver, 'drag'),
    total: elapsed(sender, 'move', receiver, 'drag'),
  };
}

export function summary({ settings, pages, rows }) {
  const wire = traffic(rows);
  const direct = sum(Object.values(pages).map(p => p.sent));
  const packets = sum(Object.values(pages).map(p => p.packets ?? 0));
  const bytes = sum(rows.map(r => r.up + r.down)) + direct;
  const result = { settings, bytes, direct, packets, requests: rows.length, wire, scenes: {} };
  for (const { storage } of rows) {
    if (!storage) continue;
    result.storage ??= {};
    for (const [name, count] of Object.entries(storage)) {
      result.storage[name] = (result.storage[name] ?? 0) + count;
    }
  }
  for (const [name, p] of Object.entries(pages)) {
    const firstPick = events(p, 'pointerdown:pick-brick')[0] - p.start;
    const frames = p.frames.filter(([time, dt]) => dt > 0 && (!firstPick || time >= firstPick));
    const times = frames.map(([, dt]) => dt);
    result.scenes[name] = {
      fcp: p.fcp, draw: round(p.frames[0][0]), canvas: p.size,
      fps: round(1000 * times.length / sum(times)), frameMs: stats(times),
      links: p.links?.length,
      linksAfterPickup: firstPick ? p.links?.filter(time => time >= firstPick).length : undefined,
      longTasksAfterPickup: firstPick && (p.observesTasks || p.tasks.length)
        ? p.tasks.filter(([time]) => time >= firstPick).length : undefined,
      calls: stats(frames.map(f => f[2])), triangles: stats(frames.map(f => f[3])),
      longTasks: stats(p.tasks.map(t => t[1])), heap: stats(p.heap.map(h => h[1])),
    };
  }
  const host = settings.phones ? pages.hostPhone : pages.laptop;
  const { phone } = pages;
  if (settings.scenario === 'idle') result.idle = traffic(rows.filter(r => r.phase === 'idle'));
  if (settings.scenario === 'build') {
    const pick = 'pointerdown:pick-brick';
    const put = 'click:place-brick';
    const pairs = [[host, phone], [phone, host]];
    const last = [host, phone].map(p => [...events(p, 'pick').slice(1), ...events(p, 'finish')]);
    const rightPut = events(phone, put);
    const start = events(host, put).map((t, i) => Math.max(t, rightPut[i]));
    const pageDelays = start.map((t, i) => Math.max(last[0][i], last[1][i]) - t);
    if (start.length !== settings.steps || rightPut.length !== settings.steps ||
        pairs.some(([p]) => events(p, pick).length !== settings.steps) ||
        pageDelays.some(d => !Number.isFinite(d) || d < 0)) {
      throw Error('The measured clicks do not match the steps. Inspect the raw event traces.');
    }
    const commands = rows.filter(r => r.group === 'commands');
    const seen = pairs.flatMap(([p, q]) => handSignals(p, q, pick, put));
    result.play = {
      createMs: round(durations(host, 'click:create-plot-submit', 'game')[0]),
      joinMs: round(durations(phone, 'click:join-claim-btn', 'game')[0]),
      joinToBothLiveMs: round(Math.max(events(phone, 'live')[0], events(host, 'live')[0])
        - events(phone, 'click:join-claim-btn')[0]),
      missingHandSignals: 2 * settings.steps - seen.length,
      normalTurns: stats(pageDelays.filter((_, i) => i !== 90 && i !== 114)),
      remoteDrag: settings.drag ? stats(pairs.flatMap(([p, q]) =>
        matchingEvents(p, 'move', 'drag', q).map(({ time, end }) => end - time))) : undefined,
      dragByDevice: settings.drag && settings.mode === 'hosted' ? {
        [settings.phones ? 'hostTouch' : 'mouse']: dragTiming(host, phone), touch: dragTiming(phone, host),
      } : undefined,
      pickupToLift: stats(pairs.flatMap(([p]) => durations(p, pick, 'end:pick'))),
      pickupToTarget: stats(pairs.flatMap(([p]) => durations(p, pick, 'place'))),
      pickupToPartner: stats(seen.map(signal => signal.delay)),
      handBeforeClick: seen.filter(signal => signal.beforeClick).length,
      handWithFrame: seen.filter(signal => signal.withFrame).length,
      putToClear: stats(pairs.flatMap(([p]) => durations(p, put, 'end:place'))),
      bothReady: stats(pageDelays), commandMs: stats(commands.map(r => r.ms)),
      commandWorkMs: stats(commands.map(r => r.work)),
      syncMs: stats(rows.filter(r => r.group === 'sync').map(r => r.ms)),
      buildMs: round(start.at(-1) + pageDelays.at(-1) - Math.min(...pairs.map(([p]) => events(p, pick)[0]))),
    };
  }
  return result;
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const path of process.argv.slice(2)) {
    const result = summary(JSON.parse(readFileSync(path, 'utf8')));
    console.log(JSON.stringify({ path, ...result }));
  }
}
