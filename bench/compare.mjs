import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { summary } from './report.mjs';

const [, , base, candidate, ...files] = process.argv;
assert(files.length && [base, candidate].every(s => /^[a-f0-9]{7,40}$/.test(s)),
  'Usage: node bench/compare.mjs BASE_SHA NEW_SHA trace1.json trace2.json ...');

const hashes = new Set();
const revisions = [new Set(), new Set()];
const workloads = new Map();
for (const path of files) {
  const raw = readFileSync(path);
  const hash = createHash('sha256').update(raw).digest('hex');
  assert(!hashes.has(hash), 'Duplicate measurement in ' + path);
  hashes.add(hash);
  const sample = summary(JSON.parse(raw));
  const { commit, loadStart, loadEnd, ...settings } = sample.settings;
  const side = Number(commit.startsWith(candidate));
  assert(commit.startsWith(base) !== Boolean(side), 'Unexpected or ambiguous commit ' + commit);
  revisions[side].add(commit);
  assert(revisions[side].size === 1, 'Use a longer commit prefix');
  const key = JSON.stringify({ ...settings, meter: !!sample.storage });
  if (!workloads.has(key)) workloads.set(key, [[], []]);
  workloads.get(key)[side].push(sample);
}

function median(numbers) {
  if (!numbers.every(Number.isFinite)) return null;
  const sorted = numbers.toSorted((a, b) => a - b);
  const i = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2;
}

function compare(a, b) {
  const before = median(a);
  const after = median(b);
  const reductionPct = before && after !== null ? Math.round((1 - after / before) * 1000) / 10 : null;
  return { before, after, reductionPct };
}

// Preserve missing measurements, including an entire run without a single hand signal.
function metrics(a, b) {
  const keys = new Set([...a, ...b].flatMap(r => Object.keys(r ?? {})));
  const output = {};
  for (const k of keys) {
    const left = a.map(row => row?.[k]);
    const right = b.map(row => row?.[k]);
    const value = [...left, ...right].find(v => v != null);
    if (typeof value === 'number') output[k] = compare(left, right);
    else if (value && !Array.isArray(value)) output[k] = metrics(left, right);
  }
  return output;
}

function wire(sample) {
  return { ...Object.fromEntries(Object.entries(sample.wire)
    .map(([key, row]) => [key, row.up + row.down])), direct: sample.direct };
}

const results = [];
for (const [key, pair] of workloads) {
  const [a, b] = pair;
  assert(a.length === b.length, 'Unpaired workload ' + key);
  const groups = new Set(pair.flat().flatMap(r => Object.keys(wire(r))));
  const zeros = Object.fromEntries(Array.from(groups, group => [group, 0]));
  function fields({ bytes, requests, play, storage, scenes, idle, ...other }) {
    return { bytes, requests, play, storage, scenes, idle, wire: { ...zeros, ...wire(other) } };
  }
  results.push({
    settings: JSON.parse(key), commits: revisions.map(set => [...set][0]), runsPerCommit: a.length,
    ...metrics(a.map(fields), b.map(fields)),
  });
}
for (const row of results) console.log(JSON.stringify(row));
