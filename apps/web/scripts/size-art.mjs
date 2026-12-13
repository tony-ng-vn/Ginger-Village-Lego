// Run after replacing the WebP originals. Normal builds need no image tools.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'village-art-'));

function run(command, ...args) {
  return execFileSync(command, args.map(String), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function size(source, name, width, height, quality) {
  const original = resolve(web, source + '.webp');
  const target = resolve(web, name + '.webp');
  const reference = join(work, 'reference.png');
  const encoded = join(work, 'encoded.webp');
  const decoded = join(work, 'decoded.png');
  run('dwebp', original, '-resize', width, height, '-o', reference);
  // Compare at the target resolution. Saturated stripes can need full chroma.
  for (const q of [quality, quality + 3, quality + 6, null]) {
    const options = q === null ? ['-lossless', '-near_lossless', 65] : ['-q', q, '-sharp_yuv'];
    run('cwebp', '-m', 6, ...options, reference, '-o', encoded);
    run('dwebp', encoded, '-o', decoded);
    const score = Number(run('ssimulacra2', reference, decoded).trim());
    if (score >= 85) {
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(encoded, target);
      console.log(name, statSync(original).size, statSync(target).size, score.toFixed(2));
      return;
    }
  }
  throw new Error('Check ' + source + ' at ' + width + 'px');
}

// Generate the AVIF choices directly from the original art. Chaining lossy
// conversions through the smaller WebP fallback blurs the lettering.
function illustration(name, width, height, quality) {
  const path = resolve(web, 'src/assets', name);
  const original = path + '.webp';
  const target = path + (width ? '-' + width : '') + '.avif';
  const reference = join(work, 'reference.png');
  const encoded = join(work, 'encoded.avif');
  const decoded = join(work, 'decoded.png');
  run('dwebp', original, ...(width ? ['-resize', width, height] : []), '-o', reference);
  run('avifenc', '-j', 1, '-s', 4, '-y', 444, '-q', quality, reference, encoded);
  run('avifdec', encoded, decoded);
  const score = Number(run('ssimulacra2', reference, decoded).trim());
  if (!(score >= 85)) throw new Error('Check ' + target + ' before changing its quality');
  copyFileSync(encoded, target);
  console.log(name, width, statSync(target).size, score.toFixed(2));
}

try {
  for (const [name, w, h, q] of [
    ['icing-title', 640, 273, 70],
    ['icing-title', 768, 327, 70],
    ['icing-title', 1120, 477, 67],
    ['icing-title', 0, 0, 70],
    ['builders', 240, 160, 67],
    ['builders', 450, 300, 67],
    ['builders', 0, 0, 67],
    ['first-light', 480, 320, 82],
  ]) {
    illustration(name, w, h, q);
  }
  for (const [name, w, h, q] of [
    ['builders', 450, 300, 87],
    ['first-light', 768, 512, 92],
    ['icing-title', 768, 327, 87],
    ['icing-title', 1120, 477, 87],
  ]) {
    size('src/assets/' + name, 'src/assets/' + name + '-' + w, w, h, q);
  }
  const fullPieces = [];
  for (const [dir, w, h] of [['pieces', 144, 120], ['pieces', 216, 180], ['plans', 330, 270]]) {
    const base = 'public/' + dir + '/';
    for (const file of readdirSync(resolve(web, base)).filter(file => file.endsWith('.webp')).sort()) {
      const id = file.slice(0, -5);
      size(base + id, base + w + '/' + id, w, h, 88);
      const scaled = resolve(web, base, String(w), file);
      if (w === 216 && statSync(scaled).size >= statSync(resolve(web, base, file)).size) {
        rmSync(scaled);
        fullPieces.push(file);
      }
    }
  }
  writeFileSync(resolve(web, 'src/assets/full-pieces.json'), JSON.stringify(fullPieces, null, 2) + '\n');
} finally {
  rmSync(work, { recursive: true });
}
