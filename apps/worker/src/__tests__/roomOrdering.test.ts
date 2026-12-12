import { expect, it } from 'vitest';
import { createInitialPlotState, getStageTargets, type GetPlotResponse } from '@gingerbread/domain';
import type { Env } from '../env.js';
import { PlotRoom } from '../plotRoom.js';

const origin = 'https://room.invalid/internal/';

function table() {
  let saved = createInitialPlotState({
    plotId: 'winter', publicId: 'snow', creatorNickname: 'Ruby', now: '2026-12-12T09:30:00Z',
  });
  let unavailable = false;
  const room = new PlotRoom({
    storage: {
      get: async () => saved,
      async put(_, state) {
        if (unavailable) throw new Error('Write failed');
        saved = state;
      },
    },
    getWebSockets: () => [],
    acceptWebSocket: () => {},
  }, {} as Env);
  const [first, second] = getStageTargets(1);
  const place = (piece = first!) => room.fetch(new Request(origin + 'commands', {
    method: 'POST', body: JSON.stringify({
      slot: piece.kit, command: {
        type: 'place_brick', brickId: piece.kit, targetId: piece.targetId, brickKind: piece.brickKind,
        grid: piece.grid, rotation: piece.requiredRotation,
      },
    }),
  }));
  const read = async () => (await room.fetch(new Request(origin + 'state?slot=A'))).json<GetPlotResponse>();
  return { room, place, partner: () => place(second!), read, block: (value: boolean) => { unavailable = value; } };
}

it('keeps a placement that arrives while the other builder is still joining', async () => {
  const { room, place, read } = table();
  let started!: () => void;
  let finish!: () => void;
  const receiving = new Promise<void>(resolve => { started = resolve; });
  const rest = new Promise<void>(resolve => { finish = resolve; });
  const body = new ReadableStream({
    async pull(controller) {
      started();
      await rest;
      controller.enqueue(new TextEncoder().encode('{"nickname":"Mint"}'));
      controller.close();
    },
  }, { highWaterMark: 0 });
  const join = room.fetch(new Request(origin + 'claim', { method: 'POST', body, duplex: 'half' } as RequestInit));
  await receiving;
  expect((await place()).status).toBe(200);
  finish();
  expect((await join).status).toBe(200);
  const { plot } = await read();
  expect(plot?.builders.B?.nickname).toBe('Mint');
  expect(plot?.placedBricks.map(b => b.brickId)).toEqual(['A']);
});

it('lets a builder retry after storage failed without showing a phantom piece', async () => {
  const { place, read, block } = table();
  block(true);
  expect((await place()).status).toBe(500);
  block(false);
  expect((await read()).plot?.placedBricks).toEqual([]);
  expect((await place()).status).toBe(200);
  expect((await read()).plot?.placedBricks).toHaveLength(1);
});

it('retains both successful writes when two placements arrive together', async () => {
  const { room, place, partner, read } = table();
  const join = await room.fetch(new Request(origin + 'claim', { method: 'POST', body: '{"nickname":"Mint"}' }));
  expect(join.status).toBe(200);
  const replies = await Promise.all([place(), partner()]);
  expect(replies.map(r => r.status)).toEqual([200, 200]);
  expect((await read()).plot?.placedBricks.map(b => b.brickId).sort()).toEqual(['A', 'B']);
});
