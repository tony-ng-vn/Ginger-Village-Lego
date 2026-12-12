import { expect, it } from 'vitest';
import { serveGame } from '../serveGame.js';

it('opens an invite directly without caching the address or swallowing an API error', async () => {
  const assets = {
    '/index.html': ['text/html', btoa('game')],
    '/assets/snap.wav': ['audio/wav', btoa('snap')],
  } as const;
  const get = (path: string) => serveGame(new Request('https://game.test' + path), assets);
  const invitation = get('/plot/0123456789abcdef')!;
  expect(await invitation.text()).toBe('game');
  expect(invitation.headers.get('Referrer-Policy')).toBe('no-referrer');
  expect(invitation.headers.get('Cache-Control')).toContain('no-store');
  expect(await get('/village')?.text()).toBe('game');
  expect(get('/assets/snap.wav')?.headers.get('Content-Type')).toBe('audio/wav');
  expect(get('/api/plots/0123456789abcdef')).toBeNull();
  expect(get('/missing.js')?.status).toBe(404);
  expect(get('/.openai/hosting.json')?.status).toBe(404);
});
