import { createServer, request } from 'node:http';
import { connect } from 'node:net';
import { createRequire } from 'node:module';
import { extname, resolve } from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

const mime = {
  '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json',
  '.avif': 'image/avif', '.flac': 'audio/flac', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.wav': 'audio/wav',
};

function payload(buffer, type) {
  const compressed = buffer.length >= 1024 && /^(text|application)\//.test(type);
  return { raw: buffer.length, body: compressed ? gzipSync(buffer, { level: 6 }) : buffer, compressed };
}

function bundle(dir) {
  const files = new Map();
  for (const name of readdirSync(dir, { recursive: true })) {
    const type = mime[extname(name)];
    if (!type || name === 'vercel.json') continue;
    const path = '/' + name.replaceAll('\\', '/');
    files.set(path, {
      ...payload(readFileSync(resolve(dir, name)), type), status: 200,
      headers: { 'content-type': type,
        'cache-control': path.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-cache' },
    });
  }
  if (!files.has('/index.html')) throw Error('Build the web application before measuring it.');
  return files;
}

function api(origin, req) {
  return new Promise((resolve, reject) => {
    const headers = { ...req.headers, host: origin.host, 'accept-encoding': 'identity' };
    const upstream = request(origin.origin + req.url, { method: req.method, headers }, res => {
      const parts = [];
      res.on('error', reject);
      res.on('data', part => parts.push(part));
      res.on('end', () => {
        const headers = { ...res.headers };
        for (const key of ['transfer-encoding', 'content-length', 'keep-alive', 'connection', 'date']) delete headers[key];
        const storage = headers['x-local-room-meter'] ? JSON.parse(headers['x-local-room-meter']) : undefined;
        delete headers['x-local-room-meter'];
        resolve({ storage, ...payload(Buffer.concat(parts), headers['content-type']), headers, status: res.statusCode });
      });
    });
    upstream.on('error', reject);
    req.pipe(upstream);
  });
}

// Keep invitations and private contents out of saved metrics.
function group(path) {
  if (path === '/api/plots') return 'create';
  if (path.startsWith('/api/plots/')) return path.split('/')[4] || 'plot';
  if (path.startsWith('/assets/')) return path.slice(8).replace(/-[\w-]{8}\./, '.');
  if (path.startsWith('/api/village/')) return 'village';
  return path.split('/')[1] || 'index';
}

export async function serve({ root, socket, rtt, meter = false }) {
  const files = bundle(resolve(root, 'apps/web', socket ? 'dist' : 'build'));
  const require = createRequire(resolve(root, 'apps/worker/package.json'));
  const { unstable_startWorker } = require('wrangler');
  const worker = await unstable_startWorker({
    ...(meter && { entrypoint: resolve(root, 'bench/roomMeter.mjs') }),
    config: resolve(root, 'apps/worker', socket ? 'wrangler.toml' : 'wrangler.site.toml'),
    dev: { server: { hostname: '127.0.0.1', port: 0 }, persist: false, inspector: false },
  });
  await worker.ready;
  const origin = new URL(await worker.url);
  const rows = [];
  const clients = new Set();
  const read = new WeakMap();
  let phase = 'setup';
  const server = createServer(async (req, res) => {
    const start = performance.now();
    const client = req.socket;
    const written = client.bytesWritten;
    const path = req.url.split('?')[0];
    const isApi = path.startsWith('/api/');
    const route = path === '/' || path === '/village' || path.startsWith('/plot/');
    const label = phase;
    try {
      if (rtt) await delay(rtt / 2);
      const sent = performance.now();
      const item = isApi ? await api(origin, req) : files.get(route ? '/index.html' : path);
      if (!item) return res.writeHead(404).end();
      const work = performance.now() - sent;
      const up = client.bytesRead - (read.get(client) ?? 0);
      read.set(client, client.bytesRead);
      if (rtt) await delay(rtt / 2);
      if (item.compressed) res.setHeader('content-encoding', 'gzip');
      res.setHeader('content-length', item.body.length);
      res.on('finish', () => rows.push({
        phase: label, group: group(path), status: item.status, up,
        down: client.bytesWritten - written, raw: item.raw, body: item.body.length,
        ms: performance.now() - start, work, storage: item.storage,
      }));
      res.writeHead(item.status, item.headers);
      res.end(item.body);
    } catch {
      res.writeHead(502).end();
    }
  });
  server.on('connection', client => {
    clients.add(client);
    client.on('close', () => clients.delete(client));
  });
  server.on('upgrade', (req, client, head) => {
    const row = { phase, group: 'socket', up: client.bytesRead - (read.get(client) ?? 0), down: 0 };
    rows.push(row);
    const remote = connect(Number(origin.port), origin.hostname);
    remote.on('error', () => client.destroy());
    client.on('error', () => remote.destroy());
    remote.on('close', () => client.destroy());
    client.on('close', () => remote.destroy());
    const headers = { ...req.headers, host: origin.host };
    remote.write(['GET ' + req.url + ' HTTP/1.1', ...Object.entries(headers).map(([k,v]) => k + ': ' + v),
      '', ''].join('\r\n'));
    if (head.length) remote.write(head);
    client.on('data', b => { row.up += b.length; });
    remote.on('data', b => { row.down += b.length; });
    client.pipe(remote).pipe(client);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    phase: name => { phase = name; },
    rows,
    async close() {
      const done = once(server, 'close');
      server.close();
      for (const client of clients) client.destroy();
      await done;
      await worker.dispose();
    },
  };
}
