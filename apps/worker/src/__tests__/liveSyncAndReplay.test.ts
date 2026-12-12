import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  readRoomUpdate, getStageTargets,
  type AckReplayResponse,
  type ClaimPlotSlotResponse,
  type CreatePlotResponse,
  type ExecutePlotCommandResponse,
  type GetPlotResponse,
  type WsServerMessage,
} from '@gingerbread/domain';
import { httpJson, startTestWorker, TestWsClient, type StartedTestWorker } from './harness.js';

describe('Dual-Client Live WebSocket Co-Play & Async Replay Convergence', () => {
  let srv: StartedTestWorker;

  beforeAll(async () => {
    srv = await startTestWorker();
  });

  afterAll(async () => {
    await srv.stop();
  });

  it('syncs presence, cursors, spot pings, emotes, concurrent Stage 1 builds, and async Replay + ack-replay', async () => {
    const created = await httpJson<CreatePlotResponse>(srv.baseUrl, '/api/plots', {
      body: { nickname: 'Sam' },
    });
    expect(created.status).toBe(201);
    const { pairKey } = created.data;

    const claimed = await httpJson<ClaimPlotSlotResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}/claim`,
      { body: { nickname: 'Priya' } },
    );
    expect(claimed.status).toBe(200);

    // Connect Client A with ?slot=A, and Client B binding via `hello` message
    const wsA = await TestWsClient.connect(`${srv.wsBaseUrl}/api/plots/${pairKey}/ws?slot=A`);
    const snapA = await wsA.waitForMessage<Extract<WsServerMessage, { type: 'snapshot' }>>(
      (m) => m.type === 'snapshot',
    );
    expect(snapA.plot.viewerSlot).toBe('A');
    expect(snapA.onlineSlots).toContain('A');

    const wsB = await TestWsClient.connect(`${srv.wsBaseUrl}/api/plots/${pairKey}/ws`);
    wsB.send({ type: 'hello', slot: 'B' });

    const [snapB, presenceA] = await Promise.all([
      wsB.waitForMessage<Extract<WsServerMessage, { type: 'snapshot' }>>((m) => m.type === 'snapshot'),
      wsA.waitForMessage<Extract<WsServerMessage, { type: 'presence_update' }>>(
        (m) => m.type === 'presence_update' && m.onlineSlots.includes('A') && m.onlineSlots.includes('B'),
      ),
    ]);
    expect(snapB.plot.viewerSlot).toBe('B');
    expect(presenceA.onlineSlots).toEqual(['A', 'B']);

    const carry = { grip: 'drag', points: [[-1.25, 2, 4]] } as const;
    wsA.send({
      type: 'cursor_move',
      slot: 'A',
      brickKind: 'gingerbread_base_slab',
      grid: { x: 4, y: 0, z: 4 },
      rotation: 0,
      targetId: 's1_base_left', carry,
    });
    const cursorMsg = await wsB.waitForMessage<Extract<WsServerMessage, { type: 'presence_update' }>>(
      (m) => m.type === 'presence_update' && m.cursors.A?.targetId === 's1_base_left',
    );
    expect(cursorMsg.cursors.A?.brickKind).toBe('gingerbread_base_slab');

    expect(cursorMsg.cursors.A).toMatchObject({ carry });

    // A player can release the last brick and lift a half before the next cursor broadcast.
    wsA.send({ type: 'cursor_move', slot: 'A', brickKind: null, grid: null, rotation: 0, targetId: null });
    wsA.send({
      type: 'cursor_move', slot: 'A', brickKind: 'heart_left',
      grid: { x: 6, y: 6, z: 11 }, rotation: 0, targetId: 'piece_6_6_11',
    });
    await wsB.waitForMessage(
      m => m.type === 'presence_update' && m.cursors.A?.brickKind === 'heart_left',
      1500,
    );
    wsA.send({ type: 'cursor_move', slot: 'A', brickKind: null, grid: null, rotation: 0, targetId: null });
    await wsB.waitForMessage(
      m => m.type === 'presence_update' && m.cursors.A?.grid === null,
      1500,
    );

    // Live spot_ping
    wsA.send({
      type: 'spot_ping',
      slot: 'A',
      grid: { x: 8, y: 1, z: 6 },
      targetId: 's1_tree',
      label: 'Put tree here!',
    });
    const pingMsg = await wsB.waitForMessage<Extract<WsServerMessage, { type: 'spot_ping' }>>(
      (m) => m.type === 'spot_ping',
    );
    expect(pingMsg.actorSlot).toBe('A');
    expect(pingMsg.grid).toEqual({ x: 8, y: 1, z: 6 });
    expect(pingMsg.label).toBe('Put tree here!');

    // Live emote
    wsB.send({ type: 'emote', slot: 'B', emote: 'cocoa' });
    const emoteMsg = await wsA.waitForMessage<Extract<WsServerMessage, { type: 'emote' }>>(
      (m) => m.type === 'emote',
    );
    expect(emoteMsg.actorSlot).toBe('B');
    expect(emoteMsg.emote).toBe('cocoa');

    // Concurrent Stage 1 assembly: A places Kit A via WS while B places Kit B via WS + HTTP
    const stage1 = getStageTargets(1);
    const kitATargets = stage1.filter((t) => t.kit === 'A');
    const kitBTargets = stage1.filter((t) => t.kit === 'B');

    wsA.send({ type: 'hello', slot: 'A', changes: true, placementRows: true });
    await wsA.waitForMessage(m => m.type === 'snapshot');
    const sendA = async (i: number) => {
      const t = kitATargets[i]!;
      const reqId = `req-a-${i}`;
      wsA.send({
        type: 'command',
        requestId: reqId,
        command: {
          type: 'place_brick',
          brickId: `live_${t.targetId}`,
          actorSlot: 'A',
          brickKind: t.brickKind,
          targetId: t.targetId,
          grid: t.grid,
          rotation: t.requiredRotation,
          now: new Date().toISOString(),
        },
      });
      const reply = await wsA.waitForMessage(
        (m) => m.type === 'changes' && m.requestId === reqId,
      );
      if (reply.type !== 'changes') throw new Error('Expected a placement');
      if (i === 0) expect(reply.changes).toHaveProperty('rows');
      if ('rows' in reply.changes) expect(reply.changes.rows[0]?.[1]).toBe('live_' + t.targetId);
    };

    const sendB = async (i: number) => {
      const t = kitBTargets[i]!;
      if (i % 2 === 0) {
        const reqId = `req-b-${i}`;
        wsB.send({
          type: 'command',
          requestId: reqId,
          command: {
            type: 'place_brick',
            brickId: `live_${t.targetId}`,
            actorSlot: 'B',
            brickKind: t.brickKind,
            targetId: t.targetId,
            grid: t.grid,
            rotation: t.requiredRotation,
            now: new Date().toISOString(),
          },
        });
        await wsB.waitForMessage(
          (m) => m.type === 'event_applied' && m.requestId === reqId,
        );
      } else {
        const res = await httpJson<ExecutePlotCommandResponse>(
          srv.baseUrl,
          `/api/plots/${pairKey}/commands`,
          {
            body: {
              slot: 'B',
              command: {
                type: 'place_brick',
                brickId: `live_${t.targetId}`,
                actorSlot: 'B',
                brickKind: t.brickKind,
                targetId: t.targetId,
                grid: t.grid,
                rotation: t.requiredRotation,
              },
            },
          },
        );
        expect(res.status).toBe(200);
      }
    };

    for (let i = 0; i < kitATargets.length; i++) {
      await Promise.all([sendA(i), sendB(i)]);
    }

    // Both clients must converge to Stage 2 with all Stage 1 bricks placed
    const [viewA, viewB] = await Promise.all([
      httpJson<GetPlotResponse>(srv.baseUrl, `/api/plots/${pairKey}?slot=A`),
      httpJson<GetPlotResponse>(srv.baseUrl, `/api/plots/${pairKey}?slot=B`),
    ]);
    expect(viewA.data.plot!.stage).toBe(2);
    expect(viewB.data.plot!.stage).toBe(2);
    expect(viewA.data.plot!.placedBricks.length).toBe(stage1.length);
    expect(viewB.data.plot!.placedBricks.length).toBe(stage1.length);
    expect(viewA.data.plot!.latestSeq).toBe(viewB.data.plot!.latestSeq);
    // A socket may disconnect after a save but before delivery.
    const pending = viewB.data.plot!.unseenReplayEvents.filter(e => e.kind === 'brick_placed');
    expect(pending.map(e => e.actorSlot)).toEqual(kitATargets.map(() => 'A'));

    // A returns to ordinary changes while B keeps its original socket.
    wsA.send({ type: 'hello', slot: 'A', changes: true });
    const base = await wsA.waitForMessage<Extract<WsServerMessage, { type: 'snapshot' }>>(
      m => m.type === 'snapshot' && m.plot.stage === 2,
    );
    wsA.send({
      type: 'command',
      requestId: 'req-live-surp',
      command: {
        type: 'place_surprise',
        surpriseId: 'ws-live-surprise',
        actorSlot: 'A',
        vessel: 'folded_letter',
        anchorId: 'anchor_interior_cocoa_top',
        note: 'Top secret live WebSocket note!',
        sealedUntilLightsOn: false,
        now: new Date().toISOString(),
      },
    });
    const update = await wsA.waitForMessage(m => 'requestId' in m && m.requestId === 'req-live-surp');
    expect(update.type).toBe('changes');
    if (update.type !== 'changes') throw new Error('Missing changes');
    const sender = readRoomUpdate(base.plot, update.changes)?.plot;
    expect(sender?.surprises.at(-1)?.note).toBe('Top secret live WebSocket note!');
    const bLiveSurpEvent = await wsB.waitForMessage<
      Extract<WsServerMessage, { type: 'event_applied' }>
    >(
      (m) =>
        m.type === 'event_applied' &&
        m.events.some((e) => e.kind === 'surprise_placed' && e.surpriseId === 'ws-live-surprise'),
    );
    const bProjectedSurp = bLiveSurpEvent.plot.surprises.find(
      (s) => s.surpriseId === 'ws-live-surprise',
    )!;
    expect(bProjectedSurp.note).toBeNull();
    expect(bProjectedSurp.isWrapped).toBe(true);

    // A confirmed delivery should survive a refresh, even for the original client.
    wsB.send({ type: 'hello', slot: 'B', lastSeenSeq: bLiveSurpEvent.plot.latestSeq });
    const seen = await wsB.waitForMessage<Extract<WsServerMessage, { type: 'snapshot' }>>(
      m => m.type === 'snapshot' && m.plot.latestSeq === bLiveSurpEvent.plot.latestSeq,
    );
    expect(seen.plot.unseenReplayEvents).toEqual([]);

    // Client B disconnects -> Client A observes presence drop to ['A']
    wsB.close();
    const afterLeave = await wsA.waitForMessage<
      Extract<WsServerMessage, { type: 'presence_update' }>
    >((m) => m.type === 'presence_update' && !m.onlineSlots.includes('B'));
    expect(afterLeave.onlineSlots).toEqual(['A']);

    // Async handoff while Client B is offline:
    // Client A starts the first wall and hides a second Surprise
    const stage2KitA = getStageTargets(2).filter((t) => t.kit === 'A').slice(0, 2);
    for (const t of stage2KitA) {
      const res = await httpJson<ExecutePlotCommandResponse>(
        srv.baseUrl,
        `/api/plots/${pairKey}/commands`,
        {
          body: {
            slot: 'A',
            command: {
              type: 'place_brick',
              brickId: `async_${t.targetId}`,
              actorSlot: 'A',
              brickKind: t.brickKind,
              targetId: t.targetId,
              grid: t.grid,
              rotation: t.requiredRotation,
            },
          },
        },
      );
      expect(res.status).toBe(t === stage2KitA[0] ? 200 : 409);
    }

    const asyncSurp = await httpJson<ExecutePlotCommandResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}/commands`,
      {
        body: {
          slot: 'A',
          command: {
            type: 'place_surprise',
            surpriseId: 'async-hidden-surp',
            actorSlot: 'A',
            vessel: 'photo_frame',
            anchorId: 'anchor_interior_mantel',
            note: 'Surprise while you were away!',
            sealedUntilLightsOn: false,
          },
        },
      },
    );
    expect(asyncSurp.status).toBe(200);

    // Client B returns asynchronously and gets exact ordered unseen replayEvents
    const asyncReturn = await httpJson<GetPlotResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}?slot=B`,
    );
    expect(asyncReturn.status).toBe(200);
    const replayEvents = asyncReturn.data.plot!.unseenReplayEvents;
    expect(replayEvents.length).toBe(2);

    // Strictly ascending seq order, all authored by Slot A
    for (let i = 1; i < replayEvents.length; i++) {
      expect(replayEvents[i]!.seq).toBeGreaterThan(replayEvents[i - 1]!.seq);
    }
    expect(replayEvents.every((e) => e.actorSlot === 'A')).toBe(true);
    expect(replayEvents.filter((e) => e.kind === 'brick_placed').length).toBe(1);
    expect(
      replayEvents.some(
        (e) => e.kind === 'surprise_placed' && e.surpriseId === 'async-hidden-surp',
      ),
    ).toBe(true);

    // Client B acknowledges Replay via POST /ack-replay
    const latestSeq = asyncReturn.data.plot!.latestSeq;
    const ack = await httpJson<AckReplayResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}/ack-replay`,
      {
        body: { slot: 'B', lastSeenSeq: latestSeq },
      },
    );
    expect(ack.status).toBe(200);
    expect(ack.data).toEqual({ slot: 'B', lastSeenSeq: latestSeq });

    // Future visits do NOT re-trigger already acknowledged Replay
    const afterAck = await httpJson<GetPlotResponse>(
      srv.baseUrl,
      `/api/plots/${pairKey}?slot=B`,
    );
    expect(afterAck.data.plot!.unseenReplayEvents).toEqual([]);

    wsA.close();
  });

  it('rejects WebSocket upgrade with invalid pairKey (401) and non-upgrade GET /ws (426)', async () => {
    const badWsHttp = await fetch(`${srv.baseUrl}/api/plots/invalid-key-value-1234567890/ws`);
    expect(badWsHttp.status).toBe(401);

    await expect(
      TestWsClient.connect(`${srv.wsBaseUrl}/api/plots/invalid-key-value-1234567890/ws`),
    ).rejects.toThrow();

    const created = await httpJson<CreatePlotResponse>(srv.baseUrl, '/api/plots', {
      body: { nickname: 'WsCheck' },
    });
    const nonUpgrade = await fetch(`${srv.baseUrl}/api/plots/${created.data.pairKey}/ws`);
    expect(nonUpgrade.status).toBe(426);
  });
});
