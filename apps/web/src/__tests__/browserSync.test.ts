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
