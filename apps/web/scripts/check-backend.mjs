import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const origin = process.argv[2];
assert(origin && new URL(origin).origin === origin && origin.startsWith('https://'),
  'Pass the HTTPS origin reported by the backend deployment.');
const config = JSON.parse(readFileSync(new URL('../build/vercel.json', import.meta.url), 'utf8'));
const route = config.rewrites.find(rule => rule.source === '/api/:path*');
assert.equal(route?.destination, origin + '/api/:path*',
  'The game must reach the live room server without redirecting private requests.');
