import { expect, it } from 'vitest';
import {
  getStageTargets, readRoomUpdate, type RoomChanges,
  type CreatePlotResponse,
  type GetPlotResponse,
  type WsServerMessage,
} from '@gingerbread/domain';
import { httpJson, startTestWorker } from './harness.js';

it('keeps both simultaneous placements and lets a browser catch up after reconnecting', async () => {
  const srv = await startTestWorker(true);
  try {
    const { baseUrl } = srv;
    const created = await httpJson<CreatePlotResponse>(baseUrl, '/api/plots', {
      body: { nickname: 'Sam' },
    });
    expect(created.status).toBe(201);
    const path = '/api/plots/' + created.data.pairKey;
    const sync = (body: unknown) => httpJson<{ version: string; messages: WsServerMessage[]; signal?: unknown }>(
      baseUrl, path + '/sync', { body },
    );
    expect((await sync({ slot: 'B', after: 0 })).status).toBe(403);
    const claims = await Promise.all(['Bea', 'Kai'].map(nickname =>
      httpJson(baseUrl, path + '/claim', { body: { nickname } }),
    ));
    expect(claims.map(c => c.status).sort()).toEqual([200, 409]);
    const initial = await sync({ slot: 'A', after: 0, heartbeat: true });
    expect(initial.status).toBe(200);
    expect(initial.headers.get('cache-control')).toContain('no-store');
    const idle = await sync({ slot: 'B', after: 0, version: initial.data.version, heartbeat: true });
    expect(idle.data.messages).toEqual([
      expect.objectContaining({ type: 'presence_update', onlineSlots: ['A', 'B'] }),
    ]);
    // Both phones can discover each other. Only the addressed session gets the handshake.
    const a = crypto.randomUUID();
    const b = crypto.randomUUID();
    const signal = { id: a, to: b, data: 'abcd'.repeat(30) };
    await sync({ slot: 'A', after: 0, heartbeat: true, hand: { signal } });
    const request = { slot: 'B', after: 0, version: idle.data.version, session: b };
    const addressed = await sync(request);
    expect(addressed.data.signal).toEqual(signal);
    expect(JSON.stringify(addressed.data.messages)).not.toContain(signal.data);
    expect((await sync({ ...request, session: crypto.randomUUID() })).data.signal).toEqual({ id: a });
    expect((await sync({ ...request, slot: 'A' })).data.signal).toBeUndefined();
    await sync({ slot: 'A', after: 0, heartbeat: true, hand: { signal: { ...signal, data: 'a'.repeat(20000) } } });
    expect((await sync(request)).data.signal).toEqual({ id: a });
    const cursor = {
      brickKind: 'butter_brick', targetId: 'piece_4_0_4', rotation: 0, grid: { x: 4, y: 0, z: 4 },
      carry: { grip: 'drag', points: [[-2.5, 1.25, 3], [0, 2, 4]] },
    };
    // Both phones already see the pose. The clue still travels through the room.
    const ping = { type: 'spot_ping', pingId: 'clue', grid: cursor.grid, targetId: cursor.targetId };
    await sync({ slot: 'A', after: 0, heartbeat: true, hand: { cursor, signal: { id: a }, gesture: ping } });
    const direct = { slot: 'B', after: 0, version: idle.data.version, direct: a };
    const checking = await sync(direct);
    expect(checking.data.messages).toEqual([expect.objectContaining(ping)]);
    expect(checking.data.signal).toBeUndefined();
    const replacement = await sync({ ...direct, direct: crypto.randomUUID() });
    expect(replacement.data.signal).toEqual({ id: a });
    expect(replacement.data.messages[0]).toMatchObject({ type: 'presence_update', cursors: { A: cursor } });
    expect((await sync(request)).data.messages[0]).toMatchObject({ type: 'presence_update', cursors: { A: cursor } });

    const share = async (carry: unknown) => {
      await sync({ slot: 'A', after: 0, heartbeat: true, hand: { cursor: { ...cursor, carry } } });
      const peer = await sync({ slot: 'B', after: 0, version: initial.data.version });
      expect(peer.data.messages).toHaveLength(1);
      const presence = peer.data.messages.find(m => m.type === 'presence_update');
      return presence?.cursors.A;
    };
    expect(await share(cursor.carry)).toMatchObject(cursor);
    // Discard the whole path if it could push a hand outside the playable scene.
    expect(await share({ grip: 'drag', points: [[0, 2, 3], [999, 0, 1]] })).not.toHaveProperty('carry');
    expect(await share({ grip: 'drag', points: Array(100).fill([0, 1, 0]) })).not.toHaveProperty('carry');
    expect(await share({ grip: 'snap', points: [[0, 1, 0]] })).not.toHaveProperty('carry');
    await sync({ slot: 'A', after: 0, heartbeat: true, hand: { cursor: null } });
    const released = await sync({ slot: 'B', after: 0, version: initial.data.version });
    expect(released.data.messages[0]).toMatchObject({ cursors: {} });
    const stage = getStageTargets(1);
    const place = (index: number, id = index, after?: number, seenSeq?: number, revision?: number) => {
      const t = stage[index]!;
      return httpJson<{ changes: RoomChanges; emitted: number }>(baseUrl, path + '/commands', {
        body: {
          slot: t.kit, after, seenSeq, revision,
          command: {
            type: 'place_brick', brickId: 'piece_' + stage[id]!.targetId, actorSlot: t.kit,
            targetId: t.targetId, brickKind: t.brickKind, grid: t.grid, rotation: t.requiredRotation,
          },
        },
      });
    };
    const moves = await Promise.all([place(0), place(1)]);
    expect(moves.map(m => m.status)).toEqual([200, 200]);
    // Reusing an id for the next page would collapse two pieces into one on replay.
    expect((await place(2, 0)).status).toBe(409);
    const next = await sync({ slot: 'B', after: 0, version: initial.data.version });
    const update = next.data.messages.find(m => m.type === 'event_applied');
    expect(update?.events.filter(e => e.kind === 'brick_placed')).toHaveLength(2);
    expect(update?.plot.viewerSlot).toBe('B');
    const resumed = await httpJson<GetPlotResponse>(baseUrl, path + '?slot=A');
    expect(resumed.data.plot?.placedBricks).toHaveLength(2);

    const start = initial.data.messages.find(msg => msg.type === 'snapshot')!.plot;
    const catchup = await sync({ slot: 'A', after: 0, version: initial.data.version, changes: true, revision: start.revision });
    const change = catchup.data.messages.find(msg => msg.type === 'changes');
    expect(change).toBeDefined();
    expect(catchup.rawText).not.toMatch(/placedBricks|details|pairKeyHash/);
    expect(readRoomUpdate(start, change!.changes)?.plot).toEqual(resumed.data.plot);

    // The command may race a partner. Include both new events but animate only this reply's new move.
    await place(3);
    const seen = resumed.data.plot!.latestSeq;
    const own = await place(2, 2, seen, seen, resumed.data.plot!.revision);
    expect(own.data.emitted).toBe(1);
    const received = readRoomUpdate(resumed.data.plot!, own.data.changes)!;
    expect(received.events).toHaveLength(2);
    expect(own.rawText).not.toMatch(/placedBricks|details|pairKeyHash/);
    const final = await httpJson<GetPlotResponse>(baseUrl, path + '?slot=A');
    expect(received.plot).toEqual(final.data.plot);
    expect(final.data.plot!.revision).toBeGreaterThan(resumed.data.plot!.revision!);
    // B placed another brick between A's last read and the save.
    expect(final.data.plot!.builders.A!.lastSeenSeq).toBe(seen);
    expect(final.data.plot!.unseenReplayEvents.map(e => e.seq)).toEqual([seen + 1]);

    const latest = final.data.plot!.latestSeq;
    const caughtUp = await place(4, 4, latest, latest);
    expect(caughtUp.data.changes.details.builders.A!.lastSeenSeq).toBe(latest + 1);
    expect(caughtUp.data.changes.details.revision).toBe(final.data.plot!.revision! + 1);
    const invalid = await place(5, 5, latest, latest + 2);
    expect(invalid.data.changes.details.builders.B!.lastSeenSeq).toBe(final.data.plot!.builders.B!.lastSeenSeq);
  } finally {
    await srv.stop();
  }
});
