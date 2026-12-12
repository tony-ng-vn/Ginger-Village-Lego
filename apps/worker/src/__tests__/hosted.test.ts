import { expect, it } from 'vitest';
import {
  getStageTargets,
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
    const sync = (body: unknown) => httpJson<{ version: string; messages: WsServerMessage[] }>(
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
    const moves = await Promise.all(getStageTargets(1).slice(0, 2).map(t =>
      httpJson(baseUrl, path + '/commands', {
        body: {
          slot: t.kit,
          command: {
            type: 'place_brick', brickId: 'piece_' + t.targetId, actorSlot: t.kit,
            targetId: t.targetId, brickKind: t.brickKind, grid: t.grid, rotation: t.requiredRotation,
          },
        },
      }),
    ));
    expect(moves.map(m => m.status)).toEqual([200, 200]);
    const next = await sync({ slot: 'B', after: 0, version: initial.data.version });
    const update = next.data.messages.find(m => m.type === 'event_applied');
    expect(update?.events.filter(e => e.kind === 'brick_placed')).toHaveLength(2);
    expect(update?.plot.viewerSlot).toBe('B');
    const resumed = await httpJson<GetPlotResponse>(baseUrl, path + '?slot=A');
    expect(resumed.data.plot?.placedBricks).toHaveLength(2);
  } finally {
    await srv.stop();
  }
});
