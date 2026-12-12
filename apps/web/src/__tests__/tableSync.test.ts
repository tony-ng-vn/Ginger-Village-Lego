// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { browserSync } from '../lib/browserSync';
import type { BuilderCursorState } from '@gingerbread/domain';

const peer = vi.hoisted(() => ({
  connected: false,
  show: (_hand: BuilderCursorState | null) => {},
  changed: () => {},
  refresh: () => {},
  notify: vi.fn(),
}));

vi.mock('../lib/handLink', () => ({
  handLink(_key: string, _slot: string, changed: typeof peer.changed, show: typeof peer.show, refresh: typeof peer.refresh) {
    Object.assign(peer, { changed, show, refresh });
    return {
      signal: { id: 'local' }, notify: peer.notify,
      get connected() { return peer.connected; },
      discover() {}, sendEmote() {}, setAway() {}, close() {},
    };
  },
}));

const holding: BuilderCursorState = {
  slot: 'B', grid: { x: 5, y: 1, z: 4 }, rotation: 0,
  targetId: 'brick-1', brickKind: 'butter_brick', updatedAt: new Date(0).toISOString(),
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  peer.connected = false;
});

it('reduces room checks during a direct hold and reads the saved move on release', async () => {
  vi.useFakeTimers();
  const check = vi.fn(async () => Response.json({ messages: [] }));
  vi.stubGlobal('fetch', check);
  const sync = browserSync('house', 'A', 0, () => {});
  try {
    peer.connected = true;
    peer.show(null);
    await vi.advanceTimersByTimeAsync(1950);
    expect(check.mock.calls.length).toBeLessThanOrEqual(3);
    check.mockClear();
    for (let i = 0; i < 60; i++) {
      peer.show(holding);
      await vi.advanceTimersByTimeAsync(16);
    }
    expect(check.mock.calls.length).toBeLessThanOrEqual(2);
    check.mockClear();
    peer.show(null);
    await vi.advanceTimersByTimeAsync(65);
    expect(check).toHaveBeenCalledTimes(1);
    peer.connected = false;
    peer.changed();
    check.mockClear();
    await vi.advanceTimersByTimeAsync(500);
    expect(check.mock.calls.length).toBeGreaterThanOrEqual(3);
  } finally {
    sync.close();
  }
});

it('follows a release during an older read without waiting another idle interval', async () => {
  vi.useFakeTimers();
  const check = vi.fn(async () => {
    await new Promise(resolve => setTimeout(resolve, 210));
    return Response.json({ messages: [] });
  });
  vi.stubGlobal('fetch', check);
  const sync = browserSync('house', 'A', 0, () => {});
  try {
    peer.connected = true;
    peer.show(holding);
    await vi.advanceTimersByTimeAsync(80);
    peer.show(null);
    await vi.advanceTimersByTimeAsync(40);
    expect(check).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(135);
    expect(check).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(520);
    expect(check).toHaveBeenCalledTimes(2);
  } finally {
    sync.close();
  }
});

it('sends an empty refresh hint when an emote is saved and coalesces partner notifications', async () => {
  vi.useFakeTimers();
  const check = vi.fn(async () => Response.json({ messages: [] }));
  vi.stubGlobal('fetch', check);
  const sync = browserSync('house', 'A', 0, () => {});
  try {
    peer.connected = true;
    peer.show(null);
    await vi.advanceTimersByTimeAsync(100);
    sync.send({ type: 'emote', slot: 'A', emote: 'cocoa' });
    expect(peer.notify).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(80);
    expect(peer.notify.mock.calls).toEqual([[]]);
    check.mockClear();
    peer.refresh();
    peer.refresh();
    peer.refresh();
    await vi.advanceTimersByTimeAsync(100);
    expect(check).toHaveBeenCalledTimes(1);
  } finally {
    sync.close();
  }
});

it('listens for the first move during setup and backs off if a direct link never opens', async () => {
  vi.useFakeTimers();
  const hello = { type: 'presence_update', cursors: {}, onlineSlots: ['A', 'B'] };
  const check = vi.fn(async () => Response.json({ messages: [hello], signal: { id: 'other' } }));
  vi.stubGlobal('fetch', check);
  const sync = browserSync('house', 'A', 0, () => {});
  try {
    await vi.advanceTimersByTimeAsync(85);
    expect(check).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2600);
    check.mockClear();
    await vi.advanceTimersByTimeAsync(980);
    expect(check.mock.calls.length).toBeGreaterThanOrEqual(5);
    expect(check.mock.calls.length).toBeLessThanOrEqual(6);
  } finally {
    sync.close();
  }
});

it.each(['held', 'aligned', 'drag'] as const)('holds a %s piece until a reply or a newer pickup', async grip => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', async () => {
    await new Promise(resolve => setTimeout(resolve, 290));
    return Response.json({ messages: [] });
  });
  const visible: Array<string | undefined> = [];
  const sync = browserSync('house', 'A', 0, message => {
    if (message.type === 'presence_update') visible.push(message.cursors.B?.targetId ?? undefined);
  });
  try {
    peer.connected = true;
    const moving = { ...holding, carry: { grip, points: [] } } as const;
    peer.show(moving);
    await vi.advanceTimersByTimeAsync(310);
    peer.show(null);
    await vi.advanceTimersByTimeAsync(240);
    expect(visible).toEqual(['brick-1']);
    await vi.advanceTimersByTimeAsync(60);
    expect(visible).toEqual(['brick-1', undefined]);

    peer.show(moving);
    peer.show(null);
    await vi.advanceTimersByTimeAsync(160);
    peer.show({ ...holding, targetId: 'brick-2' });
    await vi.advanceTimersByTimeAsync(1200);
    expect(visible.slice(2)).toEqual(['brick-1', 'brick-2']);
    peer.show(null);
    expect(visible.at(-1)).toBeUndefined();
  } finally {
    sync.close();
  }
});
