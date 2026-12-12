export type GameAssets = Readonly<Record<string, readonly [string, string]>>;

export function serveGame(request: Request, assets: GameAssets): Response | null {
  const path = new URL(request.url).pathname;
  if (path.startsWith('/api/')) return null;
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });

  const route = path.replace(/\/+$/, '');
  // The game can help someone with a partial link before it asks for a room.
  const invite = route === '/plot' || route.startsWith('/plot/');
  const home = route === '' || route === '/village' || invite;
  const entry = assets[home ? '/index.html' : path];
  if (!entry) return new Response('Not found', { status: 404 });
  const [type, encoded] = entry;
  const headers = new Headers({
    'Content-Type': type,
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (invite) {
    headers.set('Cache-Control', 'private, no-store');
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  const content = request.method === 'HEAD' ? null : Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  return new Response(content, { headers });
}
