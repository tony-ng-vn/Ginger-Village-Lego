// @vitest-environment jsdom
import { webcrypto } from 'node:crypto';
import type { WsServerMessage } from '@gingerbread/domain';
import { afterEach, expect, it, vi } from 'vitest';
import { browserSync } from '../lib/browserSync';

type Emote = Extract<WsServerMessage, { type: 'emote' }>;
type Gesture = Extract<WsServerMessage, { type: 'emote' | 'spot_ping' }>;

async function openHandLink(receive: (message: WsServerMessage) => void) {
  vi.useFakeTimers();
  vi.stubGlobal('crypto', webcrypto);
  const stream = {
    label: 'hands', readyState: 'open', bufferedAmount: 0,
    send: vi.fn<(data: string) => void>(), close() {},
    onopen() {}, onmessage(_event: { data: unknown }) {},
  };
  vi.stubGlobal('RTCPeerConnection', class {
    iceGatheringState = 'complete';
    localDescription = { type: 'offer', sdp: 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel' };
    createDataChannel() { return stream; }
    async createOffer() { return this.localDescription; }
    async setLocalDescription() {}
    close() {}
  });
  const room = { delay: 0, messages: [] as WsServerMessage[], requests: 0, gestures: [] as Gesture[] };
  let offered = false;
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    room.requests++;
    const { hand } = JSON.parse(String(init.body));
    if (hand?.signal?.data) offered = true;
    if (hand?.gesture) room.gestures.push(hand.gesture);
    if (room.delay && !init.keepalive) await new Promise(resolve => setTimeout(resolve, room.delay));
    return Response.json({ version: 'v', signal: { id: 'partner' }, messages: room.messages });
  });
  const sync = browserSync('house', 'A', 0, receive);
  // Native Web Crypto runs outside the fake clock. The channel can open only
  // after the room receives the offer, before we count any gesture requests.
  await vi.waitFor(() => expect(offered).toBe(true), { interval: 5 });
  await vi.advanceTimersByTimeAsync(0); // Let the offer response finish.
  room.requests = 0;
  stream.onopen();
  return { sync, stream, room };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('sends all five emotes on the hand link during a stalled sync and keeps server fallback', async () => {
  const receive = vi.fn<(message: WsServerMessage) => void>();
  const { sync, stream, room } = await openHandLink(receive);
  try {
    stream.onmessage({ data: 'null' });
    room.delay = 1000;
    await vi.advanceTimersByTimeAsync(1);
    expect(room.requests).toBe(1);
    stream.send.mockClear();

    const kinds = ['wave', 'sparkle', 'cheer', 'heart', 'cocoa'] as const;
    for (const emote of kinds) sync.send({ type: 'emote', slot: 'A', emote });
    const local = receive.mock.calls.flat().filter(message => message.type === 'emote');
    expect(local.map(message => message.emote)).toEqual(kinds);
    expect(stream.send.mock.calls).toEqual(local.map(({ emoteId, emote }) => [JSON.stringify(['emote', emoteId, emote])]));
    expect(room.requests).toBe(1);

    room.delay = 0;
    await vi.advanceTimersByTimeAsync(1050);
    expect(room.gestures.at(-1)).toEqual(local.at(-1));
    stream.send.mockClear();

    stream.bufferedAmount = 2048;
    sync.send({ type: 'emote', slot: 'A', emote: 'cheer' });
    expect(stream.send).not.toHaveBeenCalled();
    stream.bufferedAmount = 0;
    await vi.advanceTimersByTimeAsync(80);
    expect(room.gestures.at(-1)).toEqual(receive.mock.calls.at(-1)?.[0]);
    stream.send.mockClear();

    sync.send({ type: 'spot_ping', slot: 'A', grid: { x: 5, y: 1, z: 4 }, label: 'Here' });
    expect(stream.send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(80);
    expect(room.gestures.at(-1)).toMatchObject({ type: 'spot_ping', label: 'Here' });
  } finally {
    sync.close();
  }
});

it('delivers partner emotes once across the hand link and older server replies without moving the cursor', async () => {
  const receive = vi.fn<(message: WsServerMessage) => void>();
  const { sync, stream, room } = await openHandLink(receive);
  try {
    const firstId = '11111111-1111-4111-8111-111111111111';
    const secondId = '22222222-2222-4222-8222-222222222222';
    const cursor = JSON.stringify({ type: 'cursor_move', grid: { x: 5, y: 1, z: 4 }, targetId: 'brick-1' });
    stream.onmessage({ data: cursor });
    expect(receive).toHaveBeenCalledWith(expect.objectContaining({
      type: 'presence_update', cursors: { B: expect.objectContaining({ targetId: 'brick-1' }) },
    }));
    await vi.advanceTimersByTimeAsync(80);
    receive.mockClear();

    for (const data of [
      JSON.stringify(['emote', firstId, 'unknown']),
      JSON.stringify(['emote', 'invalid-id', 'wave']),
      JSON.stringify(['emote', firstId, 'wave', 'A', 'forged time']),
      JSON.stringify(['spot_ping', firstId, 'wave']),
      JSON.stringify({ type: 'emote', emoteId: firstId, emote: 'wave', actorSlot: 'A', createdAt: 'forged time' }),
      '{', new Uint8Array([0]),
    ]) stream.onmessage({ data });
    expect(receive).not.toHaveBeenCalled();

    const createdAt = new Date().toISOString();
    const first: Emote = { type: 'emote', emoteId: firstId, emote: 'wave', actorSlot: 'B', createdAt };
    const second: Emote = { ...first, emoteId: secondId, emote: 'heart' };
    for (const { emoteId, emote } of [first, second, first]) {
      stream.onmessage({ data: JSON.stringify(['emote', emoteId, emote]) });
    }
    stream.onmessage({ data: cursor });
    expect(receive.mock.calls.flat()).toEqual([first, second]);

    const oldClient: Emote = { ...first, emoteId: 'server-only-id', emote: 'cocoa' };
    const ping: Gesture = {
      type: 'spot_ping', pingId: 'ping-1', actorSlot: 'B', grid: { x: 5, y: 1, z: 4 }, targetId: null, createdAt,
    };
    room.messages = [second, first, oldClient, ping, first, ping];
    stream.onmessage({ data: 'refresh' });
    await vi.advanceTimersByTimeAsync(80);
    expect(receive.mock.calls.flat()).toEqual([first, second, oldClient, ping]);
  } finally {
    sync.close();
  }
});

it.each([
  { reply: 'matched', reads: 1 },
  { reply: 'other piece', reads: 2 },
  { reply: 'canceled', reads: 2 },
])('trusts only the room when a release crosses a read and the reply is $reply', async ({ reply, reads }) => {
  const seen: (string | null)[] = [];
  const { sync, stream } = await openHandLink(message => {
    if (message.type === 'presence_update') seen.push(message.cursors.B?.targetId ?? null);
    if (message.type === 'snapshot') seen.push(...message.plot.placedBricks.map(b => b.targetId));
  });
  try {
    const cursor = {
      type: 'cursor_move', grid: { x: 5, y: 1, z: 4 }, targetId: 'pane',
      carry: { grip: 'aligned', points: [[5, 1, 4]] },
    };
    stream.onmessage({ data: JSON.stringify(cursor) });
    await vi.advanceTimersByTimeAsync(100);
    let requests = 0;
    vi.stubGlobal('fetch', async () => {
      const targetId = ++requests === 1 && reply === 'other piece' ? 'floor' : 'pane';
      const placedBricks = reply === 'canceled' ? [] : [{ targetId, placedBy: 'B' }];
      await new Promise(resolve => setTimeout(resolve, 90));
      return Response.json({ messages: [{ type: 'snapshot', plot: { latestSeq: requests, placedBricks } }] });
    });
    stream.onmessage({ data: 'placing' });
    await vi.advanceTimersByTimeAsync(50);
    expect(requests).toBe(1);
    stream.onmessage({ data: 'null' });
    expect(seen).toEqual(['pane']);
    await vi.advanceTimersByTimeAsync(400);
    expect(requests).toBe(reads);
    expect(seen).toEqual(reply === 'canceled' ? ['pane', null] :
      reply === 'matched' ? ['pane', 'pane', null] : ['pane', 'floor', 'pane', null]);
  } finally {
    sync.close();
  }
});

it('keeps the old pose until both ends agree, then round trips a drag and release in half the bytes', async () => {
  const receive = vi.fn<(message: WsServerMessage) => void>();
  const { sync, stream } = await openHandLink(receive);
  try {
    const getPacket = () => stream.send.mock.calls.at(-1)![0];
    const cursor = {
      type: 'cursor_move', slot: 'A', brickKind: 'butter_brick', rotation: 90,
      grid: { x: 5, y: 1, z: 4 }, targetId: 'brick-1', colorVariant: 'peppermint_red',
      carry: { grip: 'held', points: [] },
    } as const;
    stream.onmessage({ data: 'null' });
    sync.send(cursor);
    expect(JSON.parse(getPacket())).toEqual(cursor);
    expect(stream.send).toHaveBeenCalledWith('hands/1');
    stream.onmessage({ data: 'hands/1' });
    for (const carry of [
      { grip: 'drag', points: [[1.125, -2.35, 3], [5, 1, 3]] }, { grip: 'aligned', points: [] },
    ] as const) {
      const next = { ...cursor, carry };
      sync.send(next);
      expect(getPacket().length).toBeLessThan(JSON.stringify(next).length / 2);
      stream.onmessage({ data: getPacket() });
      expect(receive).toHaveBeenLastCalledWith(expect.objectContaining({
        type: 'presence_update', cursors: { B: expect.objectContaining({
          slot: 'B', grid: next.grid, brickKind: next.brickKind, rotation: next.rotation,
          targetId: next.targetId, colorVariant: next.colorVariant, carry,
        }) },
      }));
    }
    stream.onmessage({ data: JSON.stringify(['h', 5, 1, 4, 45, 'unknown', 'bad', 'drag', [[99, 1, 3]], null]) });
    const last = receive.mock.calls.at(-1)![0];
    expect(last).toMatchObject({ type: 'presence_update', cursors: { B: { brickKind: null, rotation: 0 } } });
    if (last.type === 'presence_update') expect(last.cursors.B?.carry).toBeUndefined();
    sync.send({ ...cursor, grid: null, targetId: null, brickKind: null, carry: undefined });
    stream.onmessage({ data: getPacket() });
    expect(receive).toHaveBeenLastCalledWith(expect.objectContaining({ cursors: {} }));
  } finally {
    sync.close();
  }
});
