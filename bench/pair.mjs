import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [, , before, after, out, count = '3', ...args] = process.argv;
const rounds = Number(count);
assert(out && Number.isSafeInteger(rounds) && rounds > 0,
  'Usage: node bench/pair.mjs BASE_DIR NEW_DIR OUTPUT_DIR [rounds] [mode scenario steps engine rtt]');

const roots = [before, after];
const revisions = roots.map(cwd => {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  assert(!git('status', '--porcelain', '--', 'apps', 'packages', 'pnpm-lock.yaml', 'package.json'),
    'Commit application changes before measuring ' + cwd);
  return git('rev-parse', 'HEAD');
});
assert.notEqual(...revisions, 'Choose two different revisions');
const script = name => fileURLToPath(new URL(name, import.meta.url));
const paths = [];
for (let round = 1; round <= rounds; round++) {
  for (const i of round % 2 ? [0, 1] : [1, 0]) {
    const path = resolve(out, revisions[i] + '-' + round + '.json');
    assert(!existsSync(path), 'Keep previous measurements. Choose a fresh output directory.');
    execFileSync(process.execPath, [script('run.mjs'), path, ...args], {
      cwd: roots[i], stdio: ['ignore', 2, 2],
    });
    paths.push(path);
  }
}
execFileSync(process.execPath, [script('compare.mjs'), ...revisions, ...paths], { stdio: 'inherit' });
