import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { build } from 'esbuild';

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
};
const assets = {};
const directory = 'apps/web/build';
for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const file = entry.parentPath + '/' + entry.name;
  const type = contentTypes[extname(file)];
  if (!type) throw new Error('Unknown asset type for ' + file);
  assets[file.slice(directory.length)] = [type, (await readFile(file)).toString('base64')];
}
if (!assets['/index.html']) throw new Error('Missing the game start page');

// Only the browser build is public. Keep room handlers and storage in the Worker.
await build({
  entryPoints: ['apps/worker/src/site.ts'],
  outfile: 'dist/server/index.js',
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  bundle: true,
  minify: true,
  define: { GAME_ASSETS: JSON.stringify(assets), MANAGED_SCHEMA: 'true' },
});
const migrations = 'apps/worker/migrations';
await mkdir('dist/.openai/drizzle', { recursive: true });
for (const name of await readdir(migrations)) {
  if (!name.endsWith('.sql')) continue;
  const sql = await readFile(migrations + '/' + name, 'utf8');
  await writeFile('dist/.openai/drizzle/' + name, sql.replaceAll(';\n\n', ';\n--> statement-breakpoint\n'));
}
if (existsSync('.openai/hosting.json')) {
  await copyFile('.openai/hosting.json', 'dist/.openai/hosting.json');
}
