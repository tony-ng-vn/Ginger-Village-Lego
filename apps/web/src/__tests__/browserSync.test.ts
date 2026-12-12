// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { browserSync } from '../lib/browserSync';

it('shares a continuous drag before it ends and flushes the release even if a poll is busy', async () => {
  vi.useFakeTimers();
  const calls: Array<{ hand?: { cursor: { carry?: { points: number[][] } } } }> = [];
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    calls.push(JSON.parse(String(init.body)));
    await new Promise(resolve => setTimeout(resolve, 45));
    return Response.json({ version: 'v', messages: [] });
  });
  const sync = browserSync('house', 'A', 0, () => {});
  try {
    await vi.advanceTimersByTimeAsync(60);
    for (let i = 1; i <= 40; i++) {
      sync.send({
        type: 'cursor_move', slot: 'A', brickKind: 'butter_brick', rotation: 0,
        grid: { x: 4, y: 0, z: 4 }, targetId: 'piece_4_0_4',
        carry: { grip: 'drag', points: [[i, 1, 3]] },
      });
      await vi.advanceTimersByTimeAsync(12);
    }
    const paths = calls.flatMap(c => c.hand?.cursor?.carry ? [c.hand.cursor.carry.points] : []);
    expect(paths.length).toBeGreaterThanOrEqual(4);
    expect(paths.length).toBeLessThanOrEqual(9);
    expect(paths.at(-1)!.length).toBeGreaterThan(1);
    expect(paths.every(p => p.length <= 8)).toBe(true);
    sync.send({ type: 'cursor_move', slot: 'A', brickKind: null, grid: null, rotation: 0, targetId: null });
    await vi.advanceTimersByTimeAsync(140);
    const lastUpdate = calls.filter(call => call.hand).at(-1)?.hand;
    expect(lastUpdate?.cursor).toMatchObject({ grid: null, targetId: null });
    expect(lastUpdate?.cursor.carry).toBeUndefined();
    sync.close();
    const total = calls.length;
    await vi.advanceTimersByTimeAsync(10000);
    expect(calls).toHaveLength(total);
  } finally {
    sync.close();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('lets a new pickup interrupt a slow read while keeping writes in order', async () => {
  vi.useFakeTimers();
  const requests: Array<{ heartbeat: boolean; hand?: { cursor: unknown } }> = [];
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)));
    if (requests.length === 2) {
      await new Promise((_, reject) => {
        init.signal!.addEventListener('abort', () => reject(new Error('Interrupted')));
      });
    }
    return Response.json({ version: 'v', messages: [] });
  });
  const sync = browserSync('house', 'B', 0, () => {});
  try {
    await vi.advanceTimersByTimeAsync(510);
    expect(requests[1]?.heartbeat).toBe(false);
    const pickup = {
      type: 'cursor_move', slot: 'B', brickKind: 'butter_brick', rotation: 0,
      grid: { x: 10, y: 0, z: 4 }, targetId: 'piece_10_0_4',
    } as const;
    sync.send(pickup);
    await vi.advanceTimersByTimeAsync(70);
    expect(requests[2]?.hand?.cursor).toEqual(pickup);
  } finally {
    sync.close();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('parks a held piece once during page sleep and refreshes immediately past a stalled read', async () => {
  vi.useFakeTimers();
  const calls: Array<{ keepalive?: boolean; cursor?: unknown; signal?: AbortSignal | null }> = [];
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    const { heartbeat, hand } = JSON.parse(String(init.body));
    calls.push({ keepalive: init.keepalive, cursor: hand?.cursor, signal: init.signal });
    if (!heartbeat) {
      await new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)));
    }
    return Response.json({ messages: [] });
  });
  const sync = browserSync('house', 'A', 0, () => {});
  try {
    const piece = {
      type: 'cursor_move', slot: 'A', brickKind: 'butter_brick', rotation: 0,
      grid: { x: 4, y: 0, z: 4 }, targetId: 'piece_4_0_4',
    } as const;
    sync.send(piece);
    await vi.advanceTimersByTimeAsync(130);
    expect(calls).toHaveLength(2);
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('pagehide'));
    await vi.advanceTimersByTimeAsync(1800);
    expect(calls[1]!.signal?.aborted).toBe(true);
    expect(calls).toHaveLength(3);
    expect(calls[2]).toMatchObject({ keepalive: true, cursor: null });
    window.dispatchEvent(new Event('pageshow'));
    await vi.advanceTimersByTimeAsync(16);
    expect(calls[3]?.cursor).toEqual(piece);
  } finally {
    sync.close();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('restores the current piece if the sleep notice reaches the room after the phone wakes', async () => {
  vi.useFakeTimers();
  const writes: Array<string | null> = [];
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    const { heartbeat, hand } = JSON.parse(String(init.body));
    if (init.keepalive) await new Promise(resolve => setTimeout(resolve, 1400));
    if (heartbeat) writes.push(hand.cursor?.targetId ?? null);
    return Response.json({ messages: [] });
  });
  const sync = browserSync('house', 'B', 0, () => {});
  try {
    const piece = {
      type: 'cursor_move', slot: 'B', brickKind: 'butter_brick', rotation: 0,
      grid: { x: 10, y: 0, z: 4 }, targetId: 'piece_10_0_4',
    } as const;
    sync.send(piece);
    await vi.advanceTimersByTimeAsync(150);
    window.dispatchEvent(new Event('pagehide'));
    await vi.advanceTimersByTimeAsync(330);
    window.dispatchEvent(new Event('pageshow'));
    await vi.advanceTimersByTimeAsync(200);
    sync.send({ ...piece, targetId: 'new-piece' });
    await vi.advanceTimersByTimeAsync(1100);
    expect(writes.slice(-2)).toEqual([null, 'new-piece']);
  } finally {
    sync.close();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('waits for a real room reply before clearing a connection warning', async () => {
  vi.useFakeTimers();
  let requests = 0;
  const reconnecting = vi.fn();
  const receive = vi.fn();
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    requests++;
    if (requests === 1) {
      await new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)));
    }
    if (requests < 4) return new Response(null, { status: 503 });
    return Response.json({ version: 'v', messages: [] });
  });
  const sync = browserSync('house', 'B', 0, receive, reconnecting);
  try {
    await vi.advanceTimersByTimeAsync(50);
    window.dispatchEvent(new Event('offline'));
    expect(reconnecting).toHaveBeenCalledWith(true);
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(1200);
    expect(requests).toBe(3);
    expect(reconnecting.mock.calls).toEqual([[true]]);
    // Our own read failure says nothing about the other player's seat.
    expect(receive).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2100);
    expect(reconnecting.mock.calls).toEqual([[true], [false]]);
    sync.close();
    window.dispatchEvent(new Event('offline'));
    expect(reconnecting).toHaveBeenCalledTimes(2);
  } finally {
    sync.close();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

const piece = {
  type: 'cursor_move', slot: 'A', brickKind: 'butter_brick', rotation: 0,
  grid: { x: 4, y: 0, z: 4 }, targetId: 'piece_4_0_4',
} as const;

it.each([
  { latency: 0, expected: [null, piece.targetId, null] },
  { latency: 100, expected: [null, piece.targetId, null] },
  { latency: 1000, expected: [null, null] },
])('keeps a quick lift and release with a $latency ms write and discards a stale lift', async ({ latency, expected }) => {
  vi.useFakeTimers();
  const hands: Array<string | null> = [];
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    const { hand } = JSON.parse(String(init.body));
    if (hand) hands.push(hand.cursor?.targetId ?? null);
    await new Promise(resolve => setTimeout(resolve, latency));
    return Response.json({ version: 'v', messages: [] });
  });
  const sync = browserSync('house', 'A', 0, () => {});
  try {
    await vi.advanceTimersByTimeAsync(4);
    sync.send(piece);
    await vi.advanceTimersByTimeAsync(10);
    if (!latency) expect(hands).toEqual([null, piece.targetId]);
    sync.send({ ...piece, grid: null, targetId: null, brickKind: null });
    await vi.advanceTimersByTimeAsync(2 * latency + 140);
    expect(hands).toEqual(expected);
  } finally {
    sync.close();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
